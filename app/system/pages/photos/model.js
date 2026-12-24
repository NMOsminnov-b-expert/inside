import { loadLayout } from '../../kernel/layoutMemory.js';
import { t as translateText } from '../../localization/index.js';
import { loadViewMode } from '../../kernel/viewMode.js';
import { loadPageSize } from './source.js';
const TILE_MIN = 190;
const TILE_MIN_PHONE = 122;
export const MOBILE_PHOTO_ROW_H = 116;
export const GAP = 12;
const CAP_H = 52;
export const isPhone = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(max-width: 767px)').matches;
export const tileMin = () => (isPhone() ? TILE_MIN_PHONE : TILE_MIN);
export const rowHeightFor = (tileW) => Math.round(tileW * 3 / 4) + CAP_H + GAP;
export const COLUMNS = [
    { key: 'thumb', label: '', width: 54, fixed: true },
    { key: 'file', label: translateText('pages.file.2'), width: 260 },
    { key: 'category', label: translateText('pages.category'), width: 150 },
    { key: 'eni', label: translateText('pages.eni'), width: 140, mono: true },
    { key: 'title', label: translateText('pages.property'), width: 260 },
    { key: 'institution', label: translateText('pages.institution.2'), width: 200 },
    { key: 'date', label: translateText('pages.taken'), width: 110 },
    { key: 'size', label: translateText('pages.size.kb'), width: 104, align: 'right' },
];
export const SORTS = [
    { key: 'added', dir: 'desc', label: translateText('pages.recently.uploaded.first') },
    { key: 'date', dir: 'desc', label: translateText('pages.newest.photos.first') },
    { key: 'date', dir: 'asc', label: translateText('pages.oldest.photos.first') },
    { key: 'eni', dir: 'asc', label: translateText('pages.by.property.eni') },
];
export const state = {
    colWidths: loadLayout('photos.widths', {}),
    filter: { q: '', category: '', noDate: false, noItem: false },
    sort: SORTS[0],
    stacks: loadViewMode('photos'),
    stack: null,
    facetsOpen: loadLayout('photos.filters', false),
    page: 1,
    pageSize: loadPageSize(),
};
export const prefs = {
    docsMode: loadLayout('photos.docs', false),
    categories: [],
};
const DEPTH = 'insideDepth';
export function photosPlace(query) {
    const q = query || {};
    return { photo: q.photo || null, deck: q.deck || null, stack: q.stack || null };
}
export function photosStep(from, to) {
    if (to.photo)
        return from.photo ? 'replace' : 'push';
    if (from.photo)
        return 'back';
    if (to.stack && to.stack !== from.stack)
        return 'push';
    if (from.stack && !to.stack)
        return 'back';
    return 'replace';
}
export function photosHistory(href, kind) {
    const s = history.state || {};
    const depth = typeof s[DEPTH] === 'number' ? s[DEPTH] : 0;
    if (kind === 'push') {
        history.pushState({ [DEPTH]: depth + 1, phoBack: { depth, href: location.hash } }, '', href);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
        return 'push';
    }
    const mark = s.phoBack;
    if (kind === 'back' && mark && mark.depth < depth && mark.href === href) {
        history.go(mark.depth - depth);
        return 'back';
    }
    if (location.hash === href)
        return 'none';
    history.replaceState(s, '', href);
    return 'replace';
}
const PHONE_VIEW_KEY = 'inside.photos.phoneView';
export const PHONE_VIEWS = ['stacks', 'list', 'ribbons', 'all'];
export function loadPhoneView() {
    try {
        const v = localStorage.getItem(PHONE_VIEW_KEY);
        return PHONE_VIEWS.includes(v) ? v : 'stacks';
    }
    catch {
        return 'stacks';
    }
}
export function savePhoneView(v) {
    try {
        localStorage.setItem(PHONE_VIEW_KEY, v);
    }
    catch { }
}
export const RIBBON_H = 222;
