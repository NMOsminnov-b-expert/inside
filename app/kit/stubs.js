// Заглушки связей с сервером и сессией E-state: контролы макета работают без них.
export class ApiError extends Error {}
export const readAuth = () => null;
export const isAborted = (e) => e?.name === 'AbortError';
export const apiGet = async () => { throw new ApiError('В макете нет сервера'); };
export const apiPost = apiGet;
export const listQuery = () => '';
export const dictionaryLabel = (code, canonical, fallback = canonical) => fallback;
export const dictionaryDescription = () => '';
export const dictionaryOptionLabel = (options, canonical) => canonical;
export const dictionaryOptionDescription = () => '';
export const dictionaryValueId = () => null;
export const dictionaryOptionId = () => null;
export const ensureReferenceLabels = async () => {};
export const noteToast = () => {};
export const canReport = () => false;
export const openReport = () => {};
export const lastFailedRequest = () => null;
export const holdSheetHistory = () => () => {};

// Процесс, права и телефон: шкала макета приходит со своей моделью (kernel/status/flow.view.js)
export const STATUS_LINE = [];
export const MECHANISM_LINE = [];
export const beforeMechanismInspection = () => false;
export const isMechanism = () => false;
export const isPriorStep = () => false;
export const statusMoves = () => [];
export const isCardReadOnly = () => false;
export const filesLocked = () => false;
export const FILE_ACTIONS = '[data-none]';
export const thumbUrl = (url) => url;
export const countLabel = () => '';
export const itemGroups = () => [];
