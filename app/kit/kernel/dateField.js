import { esc } from './dom.js';
import { t } from '../localization/index.js';
const RU = /^(\d{2})\.(\d{2})\.(\d{4})$/;
export function isoToRu(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}
export function ruToIso(text) {
    const m = RU.exec(String(text || '').trim());
    if (!m)
        return null;
    const [, d, mo, y] = m;
    const dt = new Date(Date.UTC(+y, +mo - 1, +d));
    if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d)
        return null;
    return `${y}-${mo}-${d}`;
}
export function maskRu(text) {
    const digits = String(text || '').replace(/\D/g, '').slice(0, 8);
    return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('.');
}
const CAL_ICON = `<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
  <rect x="1.5" y="2.5" width="11" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2"/>
  <path d="M1.5 5.5h11M4.5 1.5v2M9.5 1.5v2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;
export function dateFieldHTML({ value = '', attrs = '', disabled = false, required = false, label = '', calendar = false } = {}) {
    ensureBound();
    const off = disabled ? ' disabled' : '';
    if (!calendar && typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)').matches) {
        return `<span class="date-field date-native" data-date-field>
    <input class="input" type="date" ${attrs} value="${esc(value || '')}"${label ? ` aria-label="${esc(label)}"` : ''}${required ? ' required' : ''}${off}>
  </span>`;
    }
    return `<span class="date-field" data-date-field style="position:relative;display:flex;align-items:center;gap:4px;min-width:0">
    <input class="input" type="text" inputmode="numeric" autocomplete="off" maxlength="10" data-date-text
      placeholder="${esc(t('common.datePlaceholder'))}" pattern="\\d{2}\\.\\d{2}\\.\\d{4}"
      value="${esc(isoToRu(value))}"${label ? ` aria-label="${esc(label)}"` : ''}${required ? ' required' : ''}${off}
      style="flex:1 1 auto;min-width:0">
    <button type="button" class="btn btn-ghost ${calendar ? 'btn-icon' : 'btn-sm'}" ${calendar ? 'data-day-picker aria-haspopup="dialog" aria-expanded="false"' : 'data-date-cal'} title="${esc(t('common.chooseDate'))}" aria-label="${esc(t('common.chooseDate'))}"${off}>${CAL_ICON}</button>
    <input type="date" ${attrs} value="${esc(value || '')}" tabindex="-1" aria-hidden="true"${off}
      style="position:absolute;right:0;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0">
  </span>`;
}
const nativeOf = (el) => el.closest('[data-date-field]')?.querySelector('input[type="date"]');
const textOf = (el) => el.closest('[data-date-field]')?.querySelector('[data-date-text]');
function push(native, iso) {
    if (native.value === iso)
        return;
    native.value = iso;
    native.dispatchEvent(new Event('input', { bubbles: true }));
    native.dispatchEvent(new Event('change', { bubbles: true }));
}
let bound = false;
function ensureBound() {
    if (bound || typeof document === 'undefined')
        return;
    bound = true;
    document.addEventListener('input', (e) => {
        const el = e.target;
        if (!(el instanceof HTMLInputElement) || !el.matches('[data-date-text]'))
            return;
        e.stopPropagation();
        const masked = maskRu(el.value);
        if (masked !== el.value)
            el.value = masked;
        const native = nativeOf(el);
        if (!native)
            return;
        const iso = ruToIso(masked);
        if (native.parentElement.querySelector('[data-day-picker]')) {
            if (masked && !iso) {
                native.value = '';
                el.setCustomValidity(t('common.dateInvalid'));
                native.dispatchEvent(new Event('dateincomplete'));
                return;
            }
            if (!masked && el.validity.customError && !native.value) {
                el.setCustomValidity('');
                native.dispatchEvent(new Event('change', { bubbles: true }));
                return;
            }
        }
        if (!masked) {
            push(native, '');
            el.setCustomValidity('');
            return;
        }
        if (iso)
            push(native, iso);
        el.setCustomValidity(masked.length === 10 && !iso ? t('common.dateInvalid') : '');
    }, true);
    document.addEventListener('change', (e) => {
        const el = e.target;
        if (el instanceof HTMLInputElement && el.matches('[data-date-text]')) {
            e.stopPropagation();
            return;
        }
        if (!(el instanceof HTMLInputElement) || el.type !== 'date' || !el.closest('[data-date-field]'))
            return;
        const text = textOf(el);
        if (text && ruToIso(text.value) !== el.value)
            text.value = isoToRu(el.value);
    }, true);
    document.addEventListener('click', (e) => {
        const btn = e.target instanceof Element ? e.target.closest('[data-date-cal]') : null;
        if (!btn)
            return;
        const native = nativeOf(btn);
        if (!native)
            return;
        try {
            native.showPicker();
        }
        catch {
            textOf(btn)?.focus();
        }
    });
}
