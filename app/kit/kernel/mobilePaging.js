export const MOBILE_PAGE_SIZE = 15;
export const MOBILE_PAGE_SIZES = [15, 25, 50];
const KEY = 'inside.mobilePageSize';
export const isMobilePaging = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(max-width: 767px)').matches;
export function mobilePageSize() {
    try {
        const v = Number(localStorage.getItem(KEY));
        return MOBILE_PAGE_SIZES.includes(v) ? v : MOBILE_PAGE_SIZE;
    }
    catch {
        return MOBILE_PAGE_SIZE;
    }
}
export function saveMobilePageSize(n) {
    try {
        localStorage.setItem(KEY, String(n));
    }
    catch { }
}
export const pageSizeOk = (n, sizes) => (isMobilePaging() ? MOBILE_PAGE_SIZES : sizes).includes(n);
