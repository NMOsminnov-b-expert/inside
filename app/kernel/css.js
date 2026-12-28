// Модуль подключает свой CSS сам, один раз за сессию.
//
// Хранится обещание загрузки, а не отметка «уже подключён»: отметка ставилась
// до onload, и повторный вызов, пока файл грузится (быстрый переход A→B→A),
// разрешался сразу — разметка рисовалась без стилей (код-ревью 09.10.2026).
const loading = new Map();
export const PHONE_MEDIA = '(max-width: 767px)';

export function ensureStyle(href) {
  if (loading.has(href)) return loading.get(href);

  const done = new Promise((resolve) => {
    // Стили страниц ложатся в нижний слой, чтобы правила набора (app/kit) были главнее.
    // Библиотеки, набор телефона и экран осмотрщика — без слоя. Карта — в слое страниц:
    // её `position:relative` иначе перебивает размеры карты, заданные страницей.
    const own = !/vendor(?!\/maplibre)|osmotr|kit\/phone|phoneShell/.test(href);
    const link = document.createElement(own ? 'style' : 'link');
    if (own) link.textContent = `@import url('${new URL(href, document.baseURI).href}') layer(mock);`;
    else { link.rel = 'stylesheet'; link.href = href; }
    if (/kit\/phone/.test(href)) link.media = PHONE_MEDIA;
    link.dataset.moduleStyle = href;
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.appendChild(link);
  });
  loading.set(href, done);
  return done;
}
