import { t as translate } from '../localization/index.js';
import { getLocale, getFormatLocale } from '../localization/index.js';
const GROUP_SEP = ' ';
export const num = (s) => {
    const n = parseFloat(String(s ?? '').replace(/[\s  ]/g, '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
};
export const fmt = (n) => n.toFixed(2).replace('.', ',');
function group(intPart) {
    return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEP);
}
export function fmtNum(n) {
    const v = typeof n === 'number' ? n : num(n);
    const [i, f] = v.toFixed(2).split('.');
    const sign = i.startsWith('-') ? '-' : '';
    return sign + group(i.replace('-', '')) + ',' + f;
}
export function fmtInt(n) {
    const v = typeof n === 'number' ? n : num(n);
    const i = Math.round(v);
    const sign = i < 0 ? '-' : '';
    return sign + group(String(Math.abs(i)));
}
export const fmtLocale = (v, digits = 0) => (v == null || v === '' ? '—'
    : Number(v).toLocaleString(getFormatLocale(), { maximumFractionDigits: digits }));
export const fmtMoney = (v) => fmtLocale(v, 2);
export function fmtDate(v, fallback = String) {
    if (!v)
        return '';
    const d = new Date(v);
    if (Number.isNaN(d.getTime()))
        return fallback(v);
    const dateOnly = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
    return d.toLocaleDateString(getFormatLocale(), dateOnly ? { timeZone: 'UTC' } : undefined);
}
export function numOrNull(v) {
    const s = String(v ?? '').replace(/\s/g, '').replace(',', '.');
    if (!s)
        return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}
const ENI_GROUPS = [1, 2, 2, 4, 4, 2, 3];
export const ENI_LENGTH = ENI_GROUPS.reduce((a, b) => a + b, 0);
export const eniDigits = (value) => String(value ?? '').replace(/\D/g, '');
export function fmtEni(value) {
    let rest = eniDigits(value);
    if (!rest)
        return '';
    const out = [];
    for (const size of ENI_GROUPS) {
        if (!rest)
            break;
        out.push(rest.slice(0, size));
        rest = rest.slice(size);
    }
    if (rest)
        out.push(rest);
    return out.join('-');
}
export const ENI_MIN_DIGITS = 10;
export function eniError(value) {
    const raw = String(value ?? '').trim();
    if (!raw)
        return '';
    if (!/^[0-9-]+$/.test(raw))
        return translate('cards.eniChars');
    if (/^-|-$|--/.test(raw))
        return translate('cards.eniHyphens');
    const digits = raw.replace(/\D/g, '');
    if (digits.length < ENI_MIN_DIGITS) {
        return translate('cards.eniLengthError', { value1: ENI_MIN_DIGITS, value2: digits.length });
    }
    return '';
}
export const eniRegionCode = (value) => String(value ?? '').replace(/\D/g, '').charAt(0) || '';
export const parseEni = (value) => eniDigits(value);
export const round2 = (x) => Math.round(x * 100) / 100;
export const norm = (s) => (s || '').toLowerCase().replace(/ё/g, 'е');
export function plural(n, one, few, many) {
    if (getLocale() === 'ky')
        return one;
    if (getLocale() === 'en')
        return Math.abs(n) === 1 ? one : many;
    const a = Math.abs(Math.round(n)) % 100;
    if (a > 10 && a < 20)
        return many;
    const b = a % 10;
    if (b === 1)
        return one;
    if (b >= 2 && b <= 4)
        return few;
    return many;
}
export function fmtSize(bytes, kb, mb) {
    const size = Number(bytes) || 0;
    if (size <= 0)
        return '';
    return size < 1024 * 1024
        ? `${fmtInt(Math.max(1, Math.round(size / 1024)))} ${kb}`
        : `${fmtNum(Math.round(size / 1024 / 102.4) / 10)} ${mb}`;
}
export function fmtBishkekTime(iso) {
    if (!iso)
        return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(getFormatLocale(), {
        timeZone: 'Asia/Bishkek', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
}
export function fmtDateTime(iso, timeZone) {
    if (!iso)
        return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(getFormatLocale(), { dateStyle: 'short', timeStyle: 'short', timeZone });
}
export const fmtBishkekDateTime = (iso) => fmtDateTime(iso, 'Asia/Bishkek');
