/* То, что в E-state делает сборщик: стили, тексты и адрес сервера. */

export const __env = { VITE_API_BASE: '/api', VITE_AUTH_BASE: '/auth', DEV: false, PROD: true, MODE: 'mock' };
const loaded = new Map();
/** Стиль экрана: вне слоёв, как набор, но до правок макета (new-style.css) */
export const __css = (href) => {
  if (!loaded.has(href)) loaded.set(href, new Promise((done) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: done, onerror: done });
    link.dataset.systemStyle = '';
    document.querySelector('link[href*="kit/extra.css"]').before(link);
  }));
  return loaded.get(href);
};
export const __text = (href) => fetch(href).then((r) => r.text());
