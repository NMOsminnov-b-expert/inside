// Результаты осмотра объекта — то, что осмотрщик вносит на месте: значения
// полей по каждому ОИ, заметка, снимки, отметка «осмотр завершён» и
// выявленное на осмотре.
//
// Жили в памяти вкладки осмотрщика (pages/inspection/tasks.js) и пропадали при
// перезагрузке; ЦОД их бы не увидел. Перенесены в ядро и сохраняются общей
// частью, как назначения: их читает и экран осмотрщика, и вкладка «Результаты
// осмотра» карточки ОЦ (решение пользователя 15.10.2026, запись графа
// vyyavlennye-na-osmotre-zdaniya-…). Снимки — как документы карточек: файл в
// хранилище браузера (kernel/localFiles.js), в данных — ссылка dataUrl и ключ.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: записи осмотра, привязанные к заданию на осмотр, со
// своим автором и временем; снимки — в файловом хранилище сервера. На месте
// связь бывает плохой — приложение копит записи и снимки на телефоне и
// отправляет, когда связь есть (развилка: очередь отправки и её показ).
import { registerPersisted, scheduleSave, adoptBaseline } from './persist.js';
import { keepFileLocally } from './localFiles.js';
import { testDataOn } from './testData.js';

const key = (typeId, ocId) => `${typeId}|${ocId}`;
const results = new Map();
const blank = (typeId, ocId) => ({ id: key(typeId, ocId), typeId, ocId, note: '', photos: [], done: false, doneAt: '', assets: {}, found: [], contacts: [], scans: [], voices: [] });

// Пустой результат (заведён чтением через resultsOf) — не данные: в сохранение не идёт,
// иначе каждая копия писала бы пустые записи в свой файл.
const isEmpty = (r) => !(r.note || r.done || (r.photos || []).length || (r.found || []).length || (r.foundDecided || []).length || (r.contacts || []).length
  || (r.scans || []).length || (r.voices || []).length || Object.keys(r.assets || {}).length || Object.keys(r.people || {}).length || Object.keys(r.review || {}).length
  || Object.keys(r.fields || {}).length);

registerPersisted('inspections.results', {
  snapshot: () => [...results.values()].filter((r) => !isEmpty(r)),
  restore: (saved) => {
    if (!Array.isArray(saved)) return;
    results.clear();
    saved.filter((r) => r && r.id).forEach((r) => {
      const [typeId, ocId] = String(r.id).split('|');
      results.set(r.id, { ...blank(typeId, ocId), ...r, assets: r.assets && typeof r.assets === 'object' ? r.assets : {} });
    });
    seedDemoResults();
  },
});

// Демо-результаты осмотра (kernel/inspectionsDemo.js): добавляются, когда по
// объекту результатов ещё нет — и при первом запуске, и после восстановления
// сохранённого состояния, сделанного до их появления. Заведённое осмотрщиком
// не затирается.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: демо-результатов нет, эта подмешка уходит с засевом.
// Демо прежней версии (сохранено в браузере до правки генератора) заменяется
// новым: ver — версия демо-результатов (inspectionsDemo.js, DEMO_RESULTS_VER).
// Решения ЦОД по такому объекту при смене версии тоже сбрасываются.
let demoResults = [];
let demoVer = '';
function seedDemoResults() {
  demoResults.forEach((d) => {
    const k = key(d.typeId, d.ocId);
    const cur = results.get(k);
    if (!cur || (cur.demo && cur.demoVer !== demoVer)) {
      results.set(k, { ...blank(d.typeId, d.ocId), ...JSON.parse(JSON.stringify(d)), id: k, demo: true, demoVer });
      // Демо — исходный вид, а не правка этой копии: заводится после сбора сохранённого,
      // и без этого каждая копия переписывала все демо-результаты в свой файл
      // (проверка «общие карточки сотрудников», 04.11.2026).
      adoptBaseline('inspections.results', results.get(k));
    }
  });
}
export function registerDemoResults(list, ver = '') {
  demoResults = Array.isArray(list) ? list : [];
  demoVer = ver;
  seedDemoResults();
}

// Состояние осмотра объекта (создаётся при первом обращении).
export function resultsOf(typeId, ocId) {
  const k = key(typeId, ocId);
  if (!results.has(k)) results.set(k, blank(typeId, ocId));
  return results.get(k);
}

// Результаты осмотра объекта или null — без создания пустой записи: просмотр
// (вкладка «Результаты осмотра» карточки) не должен ничего записывать.
export const peekResults = (typeId, ocId) => results.get(key(typeId, ocId)) || null;

// Все результаты осмотров (без создания пустых) — очередь «Сканы с осмотров»
// (kernel/scanQueue.js) перебирает по ним сканы.
// Тумблер «Тестовые данные» выключен — демо-результаты (сканы, уведомления) не видны (kernel/testData.js).
export const allResults = () => [...results.values()].filter((r) => testDataOn() || !r.demo);

// Был ли осмотр объекта вообще — без создания пустой записи.
export function hasResults(typeId, ocId) {
  const r = results.get(key(typeId, ocId));
  return !!(r && (r.photos.length || r.found.length || (r.foundDecided || []).length || r.note || r.done || Object.keys(r.assets).length));
}

// Значения осмотра одного ОИ.
export function valuesOf(typeId, ocId, oiId) {
  const a = resultsOf(typeId, ocId).assets;
  const k = oiId || '';
  if (!a[k] || typeof a[k] !== 'object') a[k] = {};
  return a[k];
}

// Правка дошла до данных — сохранить (с задержкой, пачкой). Сводка ОИ, у которых правили личный слой, — пересобрать.
export const saveResults = () => { flushSummaries(); scheduleSave(); };

// --- Совместный осмотр (запись графа sovmestnyy-osmotr-odin-oc-ili-literu-naznachayut-neskolkim-osmotrschik;
// пользователь 04.12.2026: «может быть 1 огромная литера, на которую нужно уметь назначить нескольких осмотрщиков…
// ЦОДу приходит суммарная информация (но можно посмотреть и принять данные конкретного осмотрщика, либо конкретному
// вернуть на доработку)»). Значения осмотра — личным слоем осмотрщика: r.people[осмотрщик][ОИ]. r.assets[ОИ] — сводка,
// её читают «Результаты осмотра», карточка и прогресс по описи; собирается из слоёв:
//   * поле заполнил один или все одинаково — это значение;
//   * у действующих осмотрщиков ОИ разные значения («Оба значения, выбирает ЦОД») — выбор ЦОД (r.picks[ОИ][поле] —
//     чьё значение), а пока не выбрано — поля в сводке нет, поле в «разных значениях» (mergeOf, conflicts);
//   * у снятого с ОИ (передан другому, назначение снято) — только там, где действующие ничего не ввели;
//   * введённое до слоёв (r.base[ОИ]) — самым нижним.
// Действующие осмотрщики ОИ — не снятые назначения, покрывающие ОИ: их называет kernel/inspections.js (setCoActive),
// без круга импортов.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: слой — записи осмотра ОИ с автором и временем каждого поля; сводка и разные значения
// считаются запросом, выбор ЦОД — запись с автором и временем.
let coActive = () => null;
export const setCoActive = (fn) => { coActive = fn; };
export const coPeopleOf = (typeId, ocId, oiId) => coActive(typeId, ocId, oiId || '') || [];

const filledV = (v) => v != null && v !== '' && !(Array.isArray(v) && !v.length);
function flat(o, pre = '', out = {}) {
  Object.entries(o || {}).forEach(([k, v]) => {
    const p = pre ? `${pre}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, p, out);
    else if (filledV(v)) out[p] = v;
  });
  return out;
}
function unflat(m) {
  const out = {};
  Object.entries(m).forEach(([p, v]) => {
    const keys = p.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => (o[k] && typeof o[k] === 'object' ? o[k] : (o[k] = {})), out)[last] = v;
  });
  return out;
}
const normV = (v) => (Array.isArray(v) ? v.map((x) => normV(x)).sort() : typeof v === 'string' ? v.trim().toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ') : v);
const sameV = (a, b) => JSON.stringify(normV(a)) === JSON.stringify(normV(b));

const hasLayer = (r, k) => Object.values(r.people || {}).some((m) => m && m[k] && Object.keys(m[k]).length);
const dirty = new Set();

// Личный слой осмотрщика по ОИ — для правки (создаётся). Введённое до слоёв уходит в r.base.
export function personValuesOf(typeId, ocId, oiId, person) {
  const r = resultsOf(typeId, ocId);
  const k = oiId || '';
  if (!r.people || typeof r.people !== 'object') r.people = {};
  if (!hasLayer(r, k) && !(r.base && r.base[k]) && r.assets[k] && Object.keys(r.assets[k]).length) {
    r.base = { ...(r.base || {}), [k]: JSON.parse(JSON.stringify(r.assets[k])) };
  }
  const mine = r.people[person || ''] || (r.people[person || ''] = {});
  if (!mine[k] || typeof mine[k] !== 'object') mine[k] = {};
  dirty.add(`${key(typeId, ocId)}|${k}`);
  return mine[k];
}
// Личный слой — только чтение (без создания).
export function peekPersonValues(typeId, ocId, oiId, person) {
  const r = results.get(key(typeId, ocId));
  return (r && r.people && r.people[person] && r.people[person][oiId || '']) || null;
}
// Кто вносил значения по ОИ (личные слои с данными).
export function layerPeople(typeId, ocId, oiId) {
  const r = results.get(key(typeId, ocId));
  const k = oiId || '';
  return r ? Object.entries(r.people || {}).filter(([, m]) => m && m[k] && Object.keys(flat(m[k])).length).map(([p]) => p) : [];
}

// Сводка ОИ из слоёв: { values, conflicts: [{ path, by: {осмотрщик: значение}, pick }], people }.
export function mergeOf(typeId, ocId, oiId) {
  const r = results.get(key(typeId, ocId));
  const k = oiId || '';
  if (!r) return { values: {}, conflicts: [], people: [] };
  const layers = Object.entries(r.people || {}).map(([p, m]) => [p, flat(m && m[k])]).filter(([, f]) => Object.keys(f).length);
  const act = new Set(coPeopleOf(typeId, ocId, k));
  const on = layers.filter(([p]) => act.has(p));
  const out = flat(r.base && r.base[k]);
  layers.filter(([p]) => !act.has(p)).forEach(([, f]) => Object.assign(out, f));
  const pick = (r.picks && r.picks[k]) || {};
  const conflicts = [];
  new Set(on.flatMap(([, f]) => Object.keys(f))).forEach((path) => {
    const vals = on.filter(([, f]) => path in f).map(([p, f]) => [p, f[path]]);
    if (vals.every(([, v]) => sameV(v, vals[0][1]))) { out[path] = vals[0][1]; return; }
    const chosen = vals.find(([p]) => p === pick[path]);
    conflicts.push({ path, by: Object.fromEntries(vals), pick: chosen ? chosen[0] : '' });
    if (chosen) out[path] = chosen[1]; else delete out[path];
  });
  return { values: unflat(out), conflicts, people: layers.map(([p]) => p) };
}
// Пересобрать сводку ОИ (r.assets[ОИ]) — после правки слоя, выбора ЦОД, смены осмотрщиков ОИ.
export function syncSummary(typeId, ocId, oiId) {
  const r = results.get(key(typeId, ocId));
  const k = oiId || '';
  if (!r || (!hasLayer(r, k) && !(r.base && r.base[k]))) return;
  r.assets[k] = mergeOf(typeId, ocId, k).values;
}
function flushSummaries() {
  dirty.forEach((d) => { const [t, o, k] = d.split('|'); syncSummary(t, o, k); });
  dirty.clear();
}
// Выбор ЦОД из разных значений: чьё значение поля берётся в сводку.
export function setPick(typeId, ocId, oiId, path, person) {
  const r = resultsOf(typeId, ocId);
  const k = oiId || '';
  r.picks = { ...(r.picks || {}), [k]: { ...((r.picks || {})[k] || {}), [path]: person } };
  syncSummary(typeId, ocId, k);
  scheduleSave();
}

let photoSeq = 0;
export function addResultPhoto(typeId, ocId, file, fields) {
  const photo = { id: 'ph-' + Date.now().toString(36) + '-' + (++photoSeq), name: file.name || 'снимок', size: file.size, at: new Date().toISOString(), ...fields };
  photo.dataUrl = URL.createObjectURL(file);
  keepFileLocally(file, photo);
  resultsOf(typeId, ocId).photos.push(photo);
  scheduleSave();
  return photo;
}

// Документ, отсканированный осмотрщиком (решение пользователя 16.10.2026:
// «документы, отсканированные осмотрщиком помечаются, как с осмотра и их
// должен удостоверить и обработать ЦОД»): страницы — файлы, как снимки;
// состояние — «ждёт ЦОД», пока ЦОД его не удостоверил.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: скан — документ записи с источником «осмотр», автором
// и временем; удостоверение ЦОД — его действие с отметкой; развилка — куда
// скан попадает после удостоверения (документы ОЦ или ОИ) и что с
// отклонённым.
let scanSeq = 0;
function makeScanPages(files) {
  return files.map((file, i) => {
    const pg = { id: 'sp-' + Date.now().toString(36) + '-' + (++scanSeq) + '-' + i, name: file.name || 'страница', size: file.size, type: file.type || '' };
    pg.dataUrl = URL.createObjectURL(file);
    keepFileLocally(file, pg);
    return pg;
  });
}
// docType — вид документа, который предложил осмотрщик (окно прикрепления,
// 29.10.2026); ЦОД при приёме видит его первым и может поменять.
// inv — { invId, itemId }: скан по позиции описи (этап Б, В13).
export function addResultScan(typeId, ocId, files, { title = '', oiId = '', by = '', docType = '', inv = null } = {}) {
  const pages = makeScanPages(files);
  const scan = { id: 'sc-' + Date.now().toString(36) + '-' + (++scanSeq), title: title || 'Документ с осмотра', oiId, by,
    at: new Date().toISOString(), source: 'осмотр', status: 'ждёт ЦОД', pages };
  if (docType) scan.docType = docType;
  // Скан на группу позиций (акт на несколько позиций) — itemIds; на одну — itemId.
  if (inv) scan.inv = { invId: inv.invId, itemId: inv.itemId || (inv.itemIds || [])[0] || '', ...((inv.itemIds || []).length > 1 ? { itemIds: inv.itemIds.slice() } : {}) };
  const r = resultsOf(typeId, ocId);
  if (!Array.isArray(r.scans)) r.scans = [];
  r.scans.push(scan);
  scheduleSave();
  return scan;
}

// Пересъёмка возвращённого скана (этап В, пункт В3): новые страницы заменяют
// прежние, у скана снимается пометка возврата (scan.retake) и отметка разбора
// (scan.review) — в очереди «Сканы с осмотров» он снова «Ждёт разбора».
// Название и ОИ остаются прежними.
//
// Названные при возврате страницы (retake.pages, номера с 1; решение пользователя 06.11.2026
// «Названные страницы + история») заменяются по порядку новыми, остальные остаются; лишние
// новые — в конец. Без названных — заменяются все. Причины возвратов — в scan.returns
// (kernel/scanQueue.js), здесь не стираются.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: пересъёмка — новая версия того же документа с
// сохранением прежних страниц; здесь прежние страницы заменяются.
export function replaceScanPages(typeId, ocId, scanId, files, { by = '' } = {}) {
  const scan = (resultsOf(typeId, ocId).scans || []).find((s) => s.id === scanId);
  if (!scan) throw new Error('Скан не найден');
  if (!scan.retake) throw new Error('Скан не возвращён на пересъёмку');
  if (!files.length) throw new Error('Нет страниц');
  const named = (scan.retake.pages || []).filter((n) => n >= 1 && n <= (scan.pages || []).length);
  const fresh = makeScanPages(files);
  const revoke = (p) => { try { URL.revokeObjectURL(p.dataUrl); } catch (e) { /* уже отозвана */ } };
  if (named.length) {
    const pages = scan.pages.slice();
    named.forEach((n, i) => { if (fresh[i]) { revoke(pages[n - 1]); pages[n - 1] = fresh[i]; } });
    scan.pages = [...pages, ...fresh.slice(named.length)];
  } else {
    (scan.pages || []).forEach(revoke);
    scan.pages = fresh;
  }
  delete scan.retake;
  delete scan.review;
  scan.status = 'ждёт ЦОД';
  scan.at = new Date().toISOString();
  if (by) scan.by = by;
  scheduleSave();
  return scan;
}

// Голосовая заметка осмотрщика (решение пользователя 16.10.2026: «Голосовые
// заметки тоже»): к объекту в целом (oiId пуст) или к ОИ. Файл — как снимок.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: запись — файл осмотра на сервере с автором и
// временем; развилка — расшифровка в текст на сервере (поиск по заметкам) или
// только прослушивание.
let voiceSeq = 0;
export function addResultVoice(typeId, ocId, blob, { oiId = '', dur = 0, by = '' } = {}) {
  const ext = /ogg/.test(blob.type) ? 'ogg' : /mp4|aac/.test(blob.type) ? 'm4a' : 'webm';
  const file = new File([blob], `заметка-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`, { type: blob.type || 'audio/webm' });
  const v = { id: 'vn-' + Date.now().toString(36) + '-' + (++voiceSeq), name: file.name, size: file.size, type: file.type,
    oiId, dur: Math.round(dur), by, at: new Date().toISOString() };
  v.dataUrl = URL.createObjectURL(file);
  keepFileLocally(file, v);
  const r = resultsOf(typeId, ocId);
  if (!Array.isArray(r.voices)) r.voices = [];
  r.voices.push(v);
  scheduleSave();
  return v;
}

export function markDone(typeId, ocId, done) {
  const r = resultsOf(typeId, ocId);
  r.done = !!done;
  r.doneAt = done ? new Date().toISOString() : '';
  scheduleSave();
  return r;
}

// Приёмка осмотра ЦОД по ОИ (вкладка «Результаты осмотра», решение пользователя
// 02.11.2026 priemka-osmotra-cod-vo-vkladke-rezultaty-osmotra-po-oi-vozvrat-po-oi-v):
// review[oiId] — { state: 'accepted' | 'returned', reason, by, at }. Просмотр
// ничего не создаёт: решение читается без пустой записи.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: решение по ОИ — запись приёмки с автором и временем
// сервера и историей (принят → возвращён → принят), а не последнее значение.
// person — решение по данным этого осмотрщика (совместный осмотр, review[oiId].people[осмотрщик]); его нет —
// решение по ОИ, если ОИ принят целиком, иначе ничего: возврат другому осмотрщику этого не касается.
export function reviewOf(typeId, ocId, oiId, person) {
  const r = results.get(key(typeId, ocId));
  const rv = (r && r.review && r.review[oiId]) || null;
  if (!person || !rv || !rv.people) return rv;
  return rv.people[person] || (rv.state === 'accepted' ? rv : null);
}
// Решение по ОИ; решения по осмотрщикам (people) сохраняются, если их не передали.
export function setReview(typeId, ocId, oiId, patch) {
  const r = resultsOf(typeId, ocId);
  if (!r.review || typeof r.review !== 'object') r.review = {};
  const was = r.review[oiId];
  r.review[oiId] = { ...(was && was.people ? { people: was.people } : {}), ...patch, at: new Date().toISOString() };
  scheduleSave();
  return r.review[oiId];
}
// Решение по данным одного осмотрщика (совместный осмотр): { state: 'accepted' | 'returned', reason, by }.
export function setPersonReview(typeId, ocId, oiId, person, patch) {
  const r = resultsOf(typeId, ocId);
  if (!r.review || typeof r.review !== 'object') r.review = {};
  const was = r.review[oiId] || {};
  r.review[oiId] = { ...was, people: { ...(was.people || {}), [person]: { ...patch, at: new Date().toISOString() } } };
  scheduleSave();
  return r.review[oiId].people[person];
}

// Решения ЦОД по полям осмотра — приёмка прямо в карточке (пользователь 14.12.2026: «Мы должны суметь принять осмотр
// либо отклонить его с комментарием. Удостоверить - принять все по сути. Мы можем отклонить некоторые поля намеренно.
// Тогда принимается все кроме отклоненного. Но можно вернуться и посмотреть что предлагалось по осмотрам. (значения не
// теряем)»; отклонённое поле оставляет прежнее значение карточки — ответ «Вариант А»).
// r.fields[oiId][path] = { state: 'accepted' | 'rejected', value, prev, by, at }: value — предложенное осмотром,
// prev — значение карточки до принятия (отмена принятия возвращает его). Значения осмотра (r.assets) не трогаются.
export function fieldDecisionsOf(typeId, ocId, oiId) {
  const r = results.get(key(typeId, ocId));
  return (r && r.fields && r.fields[oiId]) || {};
}
// d = null — снять решение (поле снова ждёт приёмки).
export function setFieldDecision(typeId, ocId, oiId, path, d) {
  const r = resultsOf(typeId, ocId);
  if (!r.fields || typeof r.fields !== 'object') r.fields = {};
  const box = r.fields[oiId] || (r.fields[oiId] = {});
  if (d) box[path] = { ...d, at: new Date().toISOString() };
  else delete box[path];
  if (!Object.keys(box).length) delete r.fields[oiId];
  scheduleSave();
  return d ? box[path] : null;
}
