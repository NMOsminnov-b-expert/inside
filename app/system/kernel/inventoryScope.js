import { t } from '../localization/index.js';
const WORDS = { 'Вся опись': 'all', 'Приоритет': 'priority', 'Список': 'status', 'Подразделение': 'division', 'Позиции': 'positions' };
export const inventoryScope = (text) => !text ? t('visit.inv.all')
    : String(text).split(/( · |; )/).map((part) => WORDS[part] ? t('visit.inv.' + WORDS[part]) : part).join('');
