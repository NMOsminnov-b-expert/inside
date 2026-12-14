// Вкладка «Результаты осмотра» карточки ОЦ (ответы пользователя 30.10.2026
// «Вкладка в карточке + срез» и 02.11.2026 «Снять запрет для вкладки» —
// исключение из правила kartochki-oc-poka-ne-trogat: только пункт вкладки и
// показ результатов, только чтение).
//
// Ядро не знает видов ОИ, а подписи полей осмотра знают общие части
// осмотров (pages/inspection/form.js) — они и рисуют содержимое, регистрируясь здесь при
// загрузке (pages/inspection/results.js; страницы грузит kernel/boot.js до
// первой карточки). Модули карточек обращаются только сюда. Своих импортов у
// файла нет: модули → ядро → назначения → реестр → модули дало бы кольцо.
let impl = null;

export function setInspectionTab(fns) { impl = fns; }

// Есть ли что показывать: назначения на осмотр или введённое на осмотре.
export const hasInspection = (typeId, ocId) => !!(impl && impl.has(typeId, ocId));

export const INSPECTION_TAB = { key: 'inspection', label: 'Результаты осмотра' };

// Строка осмотра в шапке карточки ОИ (аудит этапа 1, 23.11.2026: «на этапе 1 далеко не везде есть результаты осмотра.
// Не во всех ОИ»): кто осматривал, где приёмка, сколько значений, расхождений и снимков; «Результаты осмотра»
// открывают вкладку ОЦ сразу на этом ОИ. Пусто — по ОИ осмотра не было.
export const inspectionOiStripHTML = (typeId, rec, oi) => (impl && impl.oiStrip && rec && oi ? impl.oiStrip(typeId, rec, oi) : '');
// Опознавательные сведения для окна досрочного направления (пользователь 24.11.2026: «Непонятно, кого направляешь...
// Ни назначения не видно, ни ЕНИ, ни иных параметров. Для каждого ОИ свой набор опознавательных нюансов (этажность,
// площадь, тип и т.д.)»). Объект: { title, sub, eni, facts: [строки] }; ОИ: { eni, facts: [строки] }. Виды ОИ знают
// общие части осмотров (pages/inspection/tasks.js), поэтому — регистрацией, как вкладка.
export const inspectionObjBrief = (typeId, rec) => (impl && impl.objBrief && rec ? impl.objBrief(typeId, rec) : null);
export const inspectionOiBrief = (oi) => (impl && impl.oiBrief && oi ? impl.oiBrief(oi) : { eni: (oi && oi.eni) || '', facts: [] });
// Какой ОИ выбрать во вкладке при следующем открытии — ставит строка осмотра карточки ОИ.
let focusOi = null;
export function focusInspectionOi(typeId, ocId, oiId) { focusOi = { key: `${typeId}|${ocId}`, oiId }; }
export function takeInspectionFocus(key) { if (!focusOi || focusOi.key !== key) return ''; const id = focusOi.oiId; focusOi = null; return id; }

// Подпись под текущим шагом шкалы ОЦ — где осмотр внутри шага (решение пользователя 06.11.2026
// «Шаг — по приёмке ЦОД»: «В работе» и «закончен» шаги не двигают — подписью под шагом).
export const inspectionStepNote = (typeId, rec) => (impl && impl.stepNote ? impl.stepNote(typeId, rec) : '');

// Поле «Осмотрщик» блока ответственных — по назначениям регионала, только чтение (решение
// пользователя 06.11.2026 «Только назначения»: ЦОД осмотрщика руками не задаёт; двое — оба, с ОИ).
export function inspectorsFieldHTML(rec) {
  const list = impl && impl.inspectors ? impl.inspectors(rec) : [];
  const safe = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Только чтение — не поле ввода: по строке на осмотрщика, длинный перечень ОИ переносится, а не обрезается.
  return `<div class="field"><label id="resp-insp-l">${list.length > 1 ? 'Осмотрщики' : 'Осмотрщик'}</label>
    <div class="input resp-insp" role="group" aria-labelledby="resp-insp-l" data-resp-insp title="Назначает региональный менеджер в разделе «Осмотры»">
      ${list.length ? list.map((x) => `<span>${safe(x)}</span>`).join('') : '<span class="resp-insp-none">не назначен</span>'}</div></div>`;
}

export function inspectionTabHTML(typeId, rec) {
  return impl ? impl.render(typeId, rec) : '<div class="empty">Результаты осмотра недоступны.</div>';
}

// Просмотрщик карточки на вкладке — тот же, что на остальных вкладках ОЦ и ОИ
// («Фото · Документы · Сравнение»; пользователь 02.11.2026: «Просмотрщик у нас
// уже существует со всеми его режимами. Так же нужны и документы со
// сравнением»). Снимки в нём — снимки осмотра выбранного во вкладке: держатель
// того же вида, что у ОИ (photos — {категория: число}, photoFiles — файлы), с
// пометкой inspectionPhotos (просмотрщик читает его сам и не даёт переносить,
// kernel/viewer/deps.js, photo.js). Просмотрщику отдаётся наследник контекста
// карточки с этим держателем вместо ctx.oi: сам ctx.oi на вкладке не меняется
// (по нему карточка строит крошки и обработчики литер).
export function inspectionViewerCtx(ctx) {
  if (!impl || !impl.holder || ctx.tab !== 'inspection' || !ctx.rec || !hasInspection(ctx.manifest.id, ctx.rec.id)) return ctx;
  const holder = impl.holder(ctx.manifest.id, ctx.rec);
  return Object.create(ctx, { oi: { value: holder, enumerable: true } });
}

// При входе на вкладку просмотрщик открывается на снимках осмотра («Фото»);
// дальше режим — как выберет человек. ui — состояние карточки модуля.
export function syncInspectionViewer(ui, onTab) {
  if (onTab && !ui.inspViewer && !ui.viewerClosed) ui.viewer = { mode: 'photo' };
  ui.inspViewer = !!onTab;
  // Документ, заказанный ссылкой с другой страницы (openDocNext), — открыть в просмотрщике карточки.
  if (pendingDoc && Date.now() - pendingDoc.at < 8000) {
    ui.viewer = { mode: 'doc' };
    ui.viewerDoc = { scope: pendingDoc.scope, id: pendingDoc.id };
    ui.viewerClosed = false;
    pendingDoc = null;
  }
}

// Открыть карточку сразу на документе (пользователь 06.11.2026 на «Открыть документ у объекта» со
// страницы сканов: «Разрешаю — только это»). Страница вызывает перед переходом в карточку; карточка
// при первой отрисовке просмотрщика (syncInspectionViewer — общий вызов всех модулей карточек)
// выбирает этот документ. scope — 'oc' или id ОИ, где лежит документ.
let pendingDoc = null;
export function openDocNext(scope, id) {
  pendingDoc = id ? { scope: scope || 'oc', id, at: Date.now() } : null;
}

// --- Приёмка осмотра в карточке ОЦ (пользователь 14.12.2026) ---------------------------------------------------------
// Поля, пришедшие с осмотра, подсвечены прямо в карточке: щелчок — принять или отклонить, принятое можно отменить;
// в шапке — «Удостоверить после осмотра» (принять всё, кроме отклонённого) и «Вернуть на доосмотр»; в ящике карточки —
// закладка «С осмотров» (как «Заметки»): значения, комментарии, голосовые, снимки, выявленное и история осмотров
// («Туда комментарии и значения как раз выйдет убрать. Тогда и экран уже не нужен будет»). Отдельная вкладка
// «Результаты осмотра» остаётся только у карточки, которая её показывает сама (механизмы: «Позиции описи не убираем.
// Там приемка остается такой же»). Рисуют общие части осмотров (pages/inspection/cardReview.js) — регистрацией.
let review = null;
export function setCardReview(fns) { review = fns; }

export const REVIEW_TAB_KEY = 'insp';
// Ящик карточки: закладка «Заметки» (notes — прежняя настройка ящика модуля или null) и «С осмотров», когда по
// объекту был осмотр. oi — ОИ открытой карточки ОИ (его раздел в закладке — первым) или null.
export function cardDrawer(typeId, rec, oi, notes) {
  const insp = review && rec && review.has(typeId, rec) ? review.tab(typeId, rec, oi) : null;
  if (!insp) return notes || null;
  return { tabs: [notes ? { key: 'notes', label: 'Заметки', ...notes } : null, { key: REVIEW_TAB_KEY, ...insp }] };
}
// Подсветить в отрисованной карточке поля, пришедшие с осмотра (root — область карточки).
export function markInspectionFields(root, typeId, rec, oi) {
  if (review && root && rec) review.mark(root, typeId, rec, oi);
}
// Кнопки приёмки в шапке карточки ОЦ — у карточки без вкладки «Результаты осмотра» (kernel/ocHead.js).
export const inspectionHeadActionsHTML = (typeId, rec) => (review && rec ? review.headActions(typeId, rec) : '');
