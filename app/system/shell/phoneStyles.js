export const PHONE_QUERY = '(max-width: 767px)';
let loading = null;
export const loadPhoneStyles = () => (loading ??= import('./phoneLayer.js'));
export const isPhoneWidth = () => typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(PHONE_QUERY).matches;
export const phoneStylesReady = () => (isPhoneWidth() ? loadPhoneStyles().catch(() => { }) : Promise.resolve());
