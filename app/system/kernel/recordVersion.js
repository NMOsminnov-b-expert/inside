import { t } from '../localization/index.js';
import { toast } from './toast.js';
const STALE_CODES = ['2131', '3105', '3208'];
export function isStaleRecord(e) {
    return !!e && e.status === 409 && STALE_CODES.includes(String(e.code));
}
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const blank = (v) => v == null || v === '';
export function diffOps(was, next, fields) {
    const ops = [];
    Object.entries(fields).forEach(([path, key]) => {
        if (!(key in next) || same(was[key], next[key]))
            return;
        const v = next[key];
        ops.push(blank(v) ? { op: 'remove', path: `/${path}` } : { op: 'replace', path: `/${path}`, value: v });
    });
    return ops;
}
export function withVersion(version, ops) {
    return ops.length ? [{ op: 'replace', path: '/version', value: version || '' }, ...ops] : null;
}
export function staleNotice() {
    toast(t('cards.recordChanged'), 'warn');
}
