import { t } from '../../localization/index.js';
export const CATEGORIES = ['estate', 'vehicle'];
export const WORK = [11, 24, 26, 25];
const MOVABLE_WORK = [11, 24];
export const workStatuses = (category) => category === 'estate' ? WORK : MOVABLE_WORK;
export const initialStatus = (category) => category === 'estate' ? 26 : 11;
export const statusLabel = (id) => t('pages.dist.st.' + id);
