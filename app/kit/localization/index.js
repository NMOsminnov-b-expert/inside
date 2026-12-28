import ru from './ru.js';
export const languages = [{ code: 'ru', label: 'RU', name: 'Русский', format: 'ru-RU' }];
export const getLocale = () => 'ru';
export const getFormatLocale = () => 'ru-RU';
export const canonicalLabel = (text) => text;
export function t(key, params = {}) {
  return (ru[key] ?? key).replace(/\{(\w+)\}/g, (m, name) => (Object.hasOwn(params, name) ? String(params[name]) : m));
}
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const pageText = (key, params = {}) => t(key, params).replace(/[&<>"']/g, (ch) => ESC[ch]);
