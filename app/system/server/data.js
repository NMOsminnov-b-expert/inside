/* Вымышленные данные экранов системы. Карточки и учреждения — те же, что в реестре макета,
   поэтому ссылки с экранов открывают живые карточки. Правки живут до перезагрузки страницы. */
import { queryAll } from '../../pages/ocMenu/query.js';
import { emptyFilter } from '../../pages/ocMenu/state.js';
import { allNodes } from '../../kernel/institutions.js';

// Случайность с постоянным зерном: числа и списки одинаковы при каждом открытии
let seed = 20261224;
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
export const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
export const pick = (list) => list[Math.floor(rnd() * list.length)];
const series = (n, a, b) => Array.from({ length: n }, () => int(a, b));
const DAY = 864e5;
export const now = Date.now();
export const ago = (days, minutes = 0) => new Date(now - days * DAY - minutes * 6e4).toISOString();
export const day = (days) => ago(days).slice(0, 10);
export const ref = (x) => (x ? { id: x.id, name: x.name } : null);

export const ROLE = [
  [1, 'Оператор ЦОД', 1], [2, 'Осмотрщик', 2], [3, 'Оценщик', 4], [4, 'От учреждения', 8], [5, 'Администратор', 16],
  [6, 'Проверяющий', 64], [7, 'Юрист', 128], [8, 'Начальник ЦОД', 512], [9, 'Оператор', 2048], [10, 'Региональный менеджер', 4096],
].map(([id, name, bit], i) => ({ id, name, bit, sort_order: i + 1 }));
export const REGION = ['г. Бишкек', 'г. Ош', 'Чуйская область', 'Ошская область', 'Иссык-Кульская область', 'Нарынская область', 'Таласская область', 'Джалал-Абадская область', 'Баткенская область']
  .map((name, i) => ({ id: 101 + i, name, sort_order: i + 1 }));
export const STATUS = [[11, 'В заполнении'], [24, 'Удостоверено по ОЦ'], [26, 'ОИ на проверке'], [25, 'Удостоверено по ОИ'], [12, 'Удостоверен по документам'], [21, 'Направлен на осмотр'],
  [13, 'Осмотрен'], [14, 'Удостоверен по результатам осмотра'], [16, 'Готов к оценке'], [22, 'В процессе оценки'], [23, 'На проверке'], [20, 'Оценён'], [19, 'В архиве']]
  .map(([id, name], i) => ({ id, name, sort_order: i + 1 }));
export const POSITIONS = [['Оператор ЦОД', [1]], ['Начальник ЦОД', [8]], ['Оператор ввода', [9]], ['Осмотрщик', [2]], ['Региональный менеджер', [10]], ['Оценщик', [3]], ['Проверяющий', [6]], ['Юрист', [7]], ['Администратор', [5]], ['Представитель учреждения', [4]]]
  .map(([name, roles], i) => ({ id: i + 1, name, roles: roles.map((r) => ref(ROLE.find((x) => x.id === r))) }));

const LAST = ['Осминнов', 'Абдылдаев', 'Бабашова', 'Карабекова', 'Молчанов', 'Сатыбалдиев', 'Токтосунов', 'Жумалиева', 'Асанов', 'Петрова', 'Кадыров', 'Исаева', 'Темиров', 'Соколов', 'Мамбетова', 'Орозбеков', 'Белова', 'Чыныбаев', 'Алиева', 'Ким', 'Нурланов', 'Турдуева', 'Волков', 'Эсенова', 'Байсеитов', 'Сыдыкова'];
const FIRST = ['Н.', 'Айсултан Марсович', 'Даяна Алтынбековна', 'Анара Тариеловна', 'Кирилл Витальевич', 'Улан', 'Эрлан Маратович', 'Гульзат', 'Бакыт', 'Ирина', 'Руслан', 'Нургуль', 'Азиз', 'Павел', 'Салтанат', 'Тимур', 'Ольга', 'Эмиль', 'Жылдыз', 'Виктор', 'Адилет', 'Мээрим', 'Артём', 'Айжан', 'Данияр', 'Асель'];
const PLACE = [9, 4, 4, 1, 4, 5, 10, 1, 1, 1, 1, 2, 3, 3, 3, 3, 6, 7, 6, 3, 3, 3, 3, 3, 10, 8];
export const USERS = LAST.map((last, i) => {
  const position = POSITIONS[PLACE[i] - 1];
  const roles = position.roles.map((r) => ROLE.find((x) => x.id === r.id));
  return {
    id: i + 1, login: `demo.user${i + 1}`, name: `${last} ${FIRST[i]}`, position: position.name, position_id: position.id,
    roles: roles.map(ref), role_ids: roles.map((r) => r.id), roles_mask: roles.reduce((m, r) => m | r.bit, 0),
    is_active: i !== 22, last_login_at: i % 9 === 8 ? null : ago(i % 5, int(5, 600)),
    email: `user${i + 1}@example.kg`, phone: `+996 555 10${10 + i} 2${i % 10}`, created: ago(200 - i), updated: ago(i), assigned_count: int(0, 90), region: REGION[i % REGION.length],
  };
});
export const team = (role) => USERS.filter((u) => u.is_active && u.role_ids.includes(role));

const TYPE_CODE = { 'residential-house': 'ResidentialHouse', apartment: 'Apartment', civil: 'Civil', 'land-plot': 'LandPlot', vehicle: 'Vehicles', mechanisms: 'Mechanisms' };
export const TYPES = Object.entries({ 'residential-house': 'Жилое здание (дом)', apartment: 'Жилое здание (квартира)', civil: 'Нежилое здание', 'land-plot': 'Земельный участок', vehicle: 'Транспортное средство', mechanisms: 'Механизмы и оборудование' })
  .map(([typeId, name], i) => ({ id: [13001, 13002, 13000, 13003, 13006, 13005][i], code: TYPE_CODE[typeId], name, sort_order: i + 1, typeId }));

const tree = allNodes();
export const INST = tree.map((n, i) => ({
  id: i + 1, key: n.id, name: n.name, parent: n.parentId ? tree.findIndex((x) => x.id === n.parentId) + 1 : null, region: REGION[i % REGION.length],
}));
INST.forEach((n) => { const up = INST.find((x) => x.id === n.parent); const same = INST.filter((x) => x.parent === n.parent).indexOf(n) + 1; n.level = up ? up.level + 1 : 1; n.code = up ? `${up.code}.${same}` : String(same); });
const instOf = (name) => INST.find((n) => n.name === name) || null;

export const CARDS = ['estate', 'vehicle', 'mech'].flatMap((kind) => {
  try { return queryAll({ filter: { ...emptyFilter(), kind }, sort: { key: 'updatedAt', dir: 'desc' }, offset: 0, limit: kind === 'estate' ? 260 : 60 }).rows; } catch (e) { console.info('[макет] нет карточек', kind, String(e)); return []; }
}).filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i).map((r, i) => {
  const type = TYPES.find((t) => t.typeId === r.typeId) || TYPES[2];
  const status = STATUS.find((s) => s.name === r.status) || STATUS[i % 8];
  const inst = instOf(r.institution) || INST[2 + (i % (INST.length - 2))];
  const mix = (list, k) => list[((i * 2654435761 + k * 40503) >>> 7) % list.length]; // нагрузка неровная, но одна и та же
  const cod = mix(team(1), 1), op = i % 3 ? mix(team(9), 2) : null, insp = i % 2 ? mix(team(2), 3) : null;
  return {
    id: r.id, eni: String(r.eni || ''), title: r.title || r.address || type.name, type: { id: type.id, code: type.code, name: type.name }, typeId: type.typeId,
    movable: type.id > 13004, status, institution: ref(inst), region: REGION[i % REGION.length], city: null, subordination: null, building_type: null, ml_url: null,
    reg_no: null, vin: null, plate: null, makes: null, purpose_tp: null, owners: [], users: [], letters: [], items: [], movable_totals: null,
    responsible: { gov: null, cod: ref(cod), op: ref(op), appr: null, insp: ref(insp) }, inspectors: insp ? [ref(insp)] : [],
    metrics: { area: int(40, 2400), land_area: int(200, 9000), oi_count: int(1, 6), photos: int(0, 24), docs: int(0, 7), pending_notes: i % 5 ? 0 : int(1, 3), oi_to_certify: 0, oi_certified: 0 },
    flags: {}, updated: ago(i % 40, int(0, 900)),
  };
});

const NOTE_TEXT = ['Площадь по техпаспорту расходится с экспликацией — прошу проверить.', 'Нужен скан правоустанавливающего документа.', 'Литера Б снесена, подтверждение у осмотрщика.', 'Адрес уточнён у представителя учреждения.', 'Фото фасада нечёткие, переснять при следующем выезде.', 'Год постройки взять из техпаспорта.', 'Доля собственника не сходится до 100%.', 'Просьба согласовать время доступа на объект.'];
let noteId = 9000;
export const NOTES = CARDS.slice(0, 70).flatMap((c, i) => Array.from({ length: 1 + (i % 3) }, (_, k) => {
  const author = USERS[(i * 3 + k) % 18], done = (i + k) % 4 === 0, age = (i * 2 + k * 5) % 60;
  return {
    id: (noteId += 1), card: { id: c.id, eni: c.eni, title: c.title, type_code: c.type.code }, card_id: c.id, card_type_code: c.type.code, card_item_id: null, card_item_letter: i % 4 === 1 ? 'А' : null,
    parent_id: null, data: null, text: NOTE_TEXT[(i + k) % NOTE_TEXT.length], mentions: i % 5 === 0 ? [{ id: 1, name: USERS[0].name, login: USERS[0].login, roles_mask: 0 }] : [],
    author: ref(author), created: ago(age, int(0, 700)), can_write_notes: true, done, done_by: done ? ref(USERS[4]) : null, done_at: done ? ago(Math.max(0, age - 2)) : null,
    mine: i % 3 === 0, to_me: i % 5 === 0, replies_count: i % 6 === 0 ? 1 : 0, replies: i % 6 === 0 ? [{ id: (noteId += 1), parent_id: noteId - 1, text: 'Принято, проверю сегодня.', author: ref(USERS[3]), created: ago(Math.max(0, age - 1)), can_write_notes: true, done: false, mentions: [] }] : [],
  };
}));

const CATEGORY = ['Фасад', 'Двор', 'Кровля', 'Помещение', 'Инженерные сети', 'Прочее'].map((name, i) => ({ id: 301 + i, name, sort_order: i + 1 }));
const picture = (a, b, label) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><path d="M0 400h640v80H0z" fill="#0003"/><path d="M130 400V210l190-90 190 90v190z" fill="#fff9"/><path d="M285 400v-90h70v90zM180 250h60v50h-60zM400 250h60v50h-60z" fill="#0004"/><text x="24" y="456" font-family="sans-serif" font-size="24" fill="#fff">${label}</text></svg>`);
const TINT = [['#9cc3e6', '#4f7fae'], ['#f0c48a', '#b97a3a'], ['#a9d6b8', '#4d8a63'], ['#c6b7e6', '#7a67ad'], ['#b9c5d1', '#66788a']];
export const PHOTOS = CARDS.slice(0, 90).flatMap((c, i) => Array.from({ length: 1 + (i % 4) }, (_, k) => {
  const category = CATEGORY[(i + k) % CATEGORY.length], added = (i + k) % 45;
  return {
    id: 5000 + i * 10 + k, card_id: c.id, card_item_id: null, card_eni: c.eni, card_title: c.title, card_type: c.type, card_institution: c.institution, card_label: null, card_movable: c.movable, card_enis: [],
    kind_id: null, kind: null, category, name: `foto-${i + 1}-${k + 1}.jpg`, doc_date: day(added + 1), content_type: 'image/svg+xml', size: int(180, 4200) * 1024, is_photo: true, url: picture(...TINT[(i + k) % TINT.length], category.name),
    confirmed_at: ago(added, int(0, 600)), archived: false, files_count: 1, files: [], status: null, institution: null, can_edit: true,
  };
}));
export { CATEGORY };
CARDS.forEach((c) => { c.metrics.photos = PHOTOS.filter((x) => x.card_id === c.id).length; });

const INBOX_KIND = [[25001, 'note_created', 'Новая заметка'], [25002, 'note_reply', 'Ответ на заметку'], [25003, 'note_mention', 'Упоминание'], [25004, 'card_assigned', 'Назначена карточка'], [25005, 'card_status_changed', 'Сменился статус'], [25008, 'visit_finished', 'Осмотр сдан'], [25009, 'visit_failed', 'Осмотр не состоялся']];
export const INBOX = Array.from({ length: 64 }, (_, i) => {
  const [id, code, name] = INBOX_KIND[i % INBOX_KIND.length], c = CARDS[(i * 7) % CARDS.length];
  return { id: 7000 + i, kind: { id, code, name, sort_order: id }, card: { id: c.id, eni: c.eni, title: c.title, type_code: c.type.code }, actor: ref(USERS[(i * 5 + 1) % 20]), created: ago(Math.floor(i / 5), int(0, 500)), unread: i < 14, text: id < 25004 ? NOTE_TEXT[i % NOTE_TEXT.length] : null, status: id === 25005 ? c.status : null };
});

const BUG_TEXT = ['Не сохраняется площадь литеры: после нажатия «Сохранить» поле пустое.', 'В таблице документов пропадает последний столбец на узком экране.', 'Добавьте отбор по году постройки.', 'Непонятно, где посмотреть историю переноса выезда.', 'Фото загружается дважды при медленной связи.', 'Экспорт в Excel не учитывает выбранный срез.', 'Подсказка перекрывает кнопку «Далее».'];
export const BUGS = Array.from({ length: 34 }, (_, i) => {
  const c = CARDS[(i * 11) % CARDS.length], status = ['new', 'in_work', 'done', 'new', 'done', 'rejected'][i % 6], user = USERS[(i * 3 + 2) % 20];
  return {
    id: 140 - i, created: ago(i, int(0, 600)), user: ref(i % 9 === 0 ? USERS[0] : user), kind: ['save', 'screen', 'other', 'other', 'slow', 'data'][i % 6], status, text: BUG_TEXT[i % BUG_TEXT.length], route: ['#/', `#/oc/${c.typeId}/${c.id}`, '#/docs', '#/photos', '#/inspections'][i % 5],
    card_id: i % 5 === 1 ? c.id : null, card_item_id: null, eni: i % 5 === 1 ? c.eni : null, item_label: i % 5 === 1 ? 'Литера А' : null, card_type_code: c.type.code, app_version: '0.119.21', has_screenshot: false, file_count: 0,
    status_comment: status === 'done' ? 'Исправлено, проверьте в новой версии.' : status === 'rejected' ? 'Так задумано: отбор есть на панели «Фильтры».' : null, handled_by: status === 'new' ? null : ref(USERS[24]), updated: status === 'new' ? null : ago(Math.max(0, i - 1)),
    context: { trail: { actions: [{ at: ago(i, 3), type: 'click', text: 'Сохранить' }], requests: [], errors: [] }, env: { viewport: '1440×900', browser: 'Chrome' } }, server_snapshot: null, files: [],
  };
});

export { series };
