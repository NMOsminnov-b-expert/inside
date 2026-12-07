// Страницы документов для запроса «Запросить документы» и образцы страниц для осмотрщика.
//
// Пользователь 05.12.2026: «Осмотрщики не факт что все знают, какой страницы не хватает. Нужны примеры. У нас есть
// руководство по страницам. Может прикрутим? Например если мы вписываем страницу техпаспорта или госакта. Для ПУД
// понятное дело не нужны примеры». Ответы: страницу указывает ЦОД — «Выпадающий список»; образцы — «Все виды
// документа» (техпаспорт Госрегистра, 2021, 2008, инвентаризационное дело 1-БТ, ведомость 2015 выглядят по-разному);
// картинки — «Локально, вне git».
//
// Здесь — только перечень документов и страниц (названия). Образцы — сканы настоящих документов из «Руководства по
// валидации»: в репозиторий они не идут, их кладёт в data/local/obrazcy-stranic/ сценарий
// tools/docs/import_obrazcy_stranic.py (перечень — index.json там же: документ → страница → виды с картинками).
// Нет папки — образцов нет, остальное работает.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: образцы — в хранилище файлов сервера (обезличенные или с доступом только у сотрудников);
// перечень страниц — справочник, который ведёт ЦОД; приложение осмотрщика берёт образцы с собой в выезд (без сети).

// Документы со страницами. match — по виду документа строки запроса (свободный ввод), без регистра.
// Порядок важен: «Кадастровый план» как отдельный документ — новый госакт на одну страницу; страница «Кадастровый
// план» техпаспорта выбирается внутри техпаспорта.
export const DOC_PAGES = [
  { key: 'tp', label: 'Техпаспорт', match: /техпаспорт|технический паспорт|тех\. паспорт|инвентаризационн|ведомость тех/i, pages: [
    { key: 'titul', label: 'Титульная страница' },
    { key: 'eksplikaciya', label: 'Экспликация к плану строений' },
    { key: 'poetazh', label: 'Поэтажный план' },
    { key: 'kadastr', label: 'Кадастровый план' },
    { key: 'harakt', label: 'Характеристика строений и сооружений' },
    { key: 'zem_ekspl', label: 'Экспликация земельного участка' },
    { key: 'zem_plan', label: 'Земельный план' },
  ] },
  { key: 'uv', label: 'Удостоверение временного пользования', match: /удостоверени[ея] временного|^ув$/i, pages: [
    { key: 'perv', label: 'Первая страница' },
    { key: 'ploshad', label: 'Площадь, основание, срок, ограничения' },
    { key: 'sdelki', label: 'Сделки, номер участка, смежества' },
    { key: 'plan', label: 'План и привязка участка' },
  ] },
  { key: 'ga', label: 'Госакт', match: /госакт|гос\. акт|государственн\S* акт/i, pages: [
    { key: 'perv', label: 'Первая страница — серия и номер' },
    { key: 'osnovanie', label: 'Площадь, основание, землепользователь' },
    { key: 'data', label: 'Дата выдачи' },
    { key: 'nomer', label: 'Номер участка и идентификационный номер' },
    { key: 'plan', label: 'План земельного участка' },
    { key: 'privyazka', label: 'Привязка земельного участка' },
    { key: 'ogranich', label: 'Ограничения права' },
    { key: 'smezh', label: 'Описание смежеств' },
    { key: 'ekspl', label: 'Экспликация земель' },
  ] },
  { key: 'kp', label: 'Кадастровый план', match: /^кадастровый план/i, pages: [
    { key: 'perv', label: 'Кадастровый план' },
  ] },
];

// Документ по виду строки запроса; нет в перечне — null (постановления, решения и прочие ПУД — без страниц).
export const docOf = (type) => DOC_PAGES.find((d) => d.match.test(String(type || '').trim())) || null;
// Страницы для выбора: у документа из одной страницы выбирать нечего.
export const pagesOf = (type) => { const d = docOf(type); return d && d.pages.length > 1 ? d.pages : []; };
export const pageOf = (type, key) => { const d = docOf(type); return (d && d.pages.find((p) => p.key === key)) || null; };
// Ключ образцов строки: документ и страница; у документа из одной страницы — она сама.
export function sampleKey(type, page) {
  const d = docOf(type);
  if (!d) return null;
  const p = d.pages.length === 1 ? d.pages[0] : d.pages.find((x) => x.key === page);
  return p ? { doc: d.key, page: p.key } : null;
}

// --- образцы (data/local/obrazcy-stranic/index.json) ------------------------------------------------------------
const BASE = 'data/local/obrazcy-stranic/';
let index = null;
let loading = null;
export function loadSamples() {
  if (index) return Promise.resolve(index);
  if (!loading) {
    loading = fetch(BASE + 'index.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((j) => { index = j && j.docs ? j : { docs: {} }; return index; });
  }
  return loading;
}
// Виды страницы: [{ variant, src }]; до загрузки перечня — пусто.
export function samplesOf(key) {
  if (!key || !index) return [];
  const d = index.docs[key.doc];
  const list = (d && d.pages && d.pages[key.page]) || [];
  return list.map((x) => ({ variant: x.variant, src: BASE + x.file }));
}
