import { t } from '../localization/index.js';
const EVENT = 'inside:app-menu';
export const appMenuItem = () => ({ key: 'app-menu', label: t('mobile.sections.title'), icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z' });
export const openAppMenu = () => document.dispatchEvent(new CustomEvent(EVENT));
export function onAppMenu(open) {
    document.addEventListener(EVENT, open);
    return () => document.removeEventListener(EVENT, open);
}
