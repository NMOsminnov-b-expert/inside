import { plateLatin } from './plateField.js';
const VX = 'A-HJ-NPR-Z0-9';
export const CHAR_CLASS = {
    d: /\d/,
    a: /[A-Z]/,
    r: /[ABDNOTCSI]/,
    x: new RegExp(`[${VX}]`),
};
const PLATE = [
    { k: 'new', label: 'pages.plate.kind.new', sample: '01 KG 123 ABC', re: /^(\d{2})KG(\d{3})([A-Z]{2,3})$/, kg: true, region: 'new',
        parts: [{ len: 2, cap: 'region', ch: 'd' }, { fixed: 'KG' }, { len: 3, cap: 'number', ch: 'd' }, { len: 3, cap: 'series', ch: 'a' }] },
    { k: 'diplomatic', label: 'pages.plate.kind.diplomatic', sample: '01 KG 59990 CD', re: /^(\d{2})KG(\d{4,5})([A-Z]{1,2})$/, kg: true, region: 'new',
        parts: [{ len: 2, cap: 'region', ch: 'd' }, { fixed: 'KG' }, { len: 5, cap: 'number', ch: 'd' }, { len: 2, cap: 'series', ch: 'a' }] },
    { k: 'old', label: 'pages.plate.kind.old', sample: 'B 1234 AB', re: /^([ABDNOTCSI])(\d{4})([A-Z]{2,3})$/, region: 'old',
        parts: [{ len: 1, cap: 'region', ch: 'r' }, { len: 4, cap: 'number', ch: 'd' }, { len: 3, cap: 'series', ch: 'a' }] },
    { k: 'oldShort', label: 'pages.plate.kind.oldShort', sample: '1234 AB', re: /^(\d{4})([A-Z]{2,3})$/,
        parts: [{ len: 4, cap: 'number', ch: 'd' }, { len: 3, cap: 'series', ch: 'a' }] },
];
export const MASKS = {
    eni: {
        field: 'eni', sep: '-',
        norm: (v) => String(v ?? '').replace(/\D/g, ''),
        offTemplate: 'not (length(eni) eq 13 or length(eni) eq 18)',
        formats: [{ k: 'eni', re: /^(\d)(\d{2})(\d{2})(\d{4})(\d{4})(\d*)$/,
                parts: [{ len: 1, cap: 'area', ch: 'd' }, { len: 2, cap: 'district', ch: 'd' }, { len: 2, cap: 'zone', ch: 'd' }, { len: 4, cap: 'quarter', ch: 'd' }, { len: 4, cap: 'plot', ch: 'd' }] }],
    },
    plate: {
        field: 'plate', sep: ' ',
        norm: (v) => plateLatin(v).replace(/[^A-Z0-9]/g, ''),
        offTemplate: null,
        formats: PLATE,
    },
    vin: {
        field: 'vin', sep: ' ',
        norm: (v) => plateLatin(v).replace(/[^A-Z0-9]/g, ''),
        offTemplate: 'length(vin) ne 17',
        formats: [{ k: 'vin', re: new RegExp(`^([${VX}]{3})([${VX}]{5})([${VX}])([${VX}])([${VX}])([${VX}]{6})$`),
                parts: [{ len: 3, cap: 'wmi', ch: 'x' }, { len: 5, cap: 'model', ch: 'x' }, { len: 1, cap: 'check', ch: 'x' }, { len: 1, cap: 'year', ch: 'x' }, { len: 1, cap: 'plant', ch: 'x' }, { len: 6, cap: 'serial', ch: 'x', ends: true }] }],
    },
};
export const formatOf = (mask, k) => mask.formats.find((f) => f.k === k) || mask.formats[0];
export const groupsOf = (fmt) => fmt.parts.filter((p) => !p.fixed);
export const emptyMask = (mask) => ({ fmt: mask.formats[0].k, segs: [], free: false, q: '', special: null });
export const maskActive = (f) => !!f && (f.free ? !!(f.q.trim() || f.special) : f.segs.some(Boolean));
export function parseFull(mask, value) {
    const n = mask.norm(value);
    for (const fmt of mask.formats) {
        const m = fmt.re.exec(n);
        if (m)
            return { fmt, segs: m.slice(1, groupsOf(fmt).length + 1) };
    }
    return null;
}
export function prefixFill(fmt, value) {
    const segs = [];
    let i = 0;
    for (const pt of fmt.parts) {
        if (i >= value.length)
            break;
        if (pt.fixed) {
            if (!pt.fixed.startsWith(value.slice(i, i + pt.fixed.length)))
                return null;
            i += pt.fixed.length;
            continue;
        }
        let take = '';
        while (take.length < pt.len && i < value.length && CHAR_CLASS[pt.ch].test(value[i]))
            take += value[i++];
        if (!take)
            return null;
        segs.push(take);
    }
    return i >= value.length ? segs : null;
}
export function guessFormat(mask, value, current) {
    const full = parseFull(mask, value);
    if (full)
        return { ...full, full: true };
    const n = mask.norm(value);
    const order = [formatOf(mask, current), ...mask.formats.filter((f) => f.k !== current)];
    for (const fmt of order) {
        const segs = prefixFill(fmt, n);
        if (segs)
            return { fmt, segs, full: false };
    }
    return null;
}
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
export function maskFilter(mask, f, fld = mask.field) {
    if (!maskActive(f))
        return '';
    if (f.free) {
        if (f.special === 'empty')
            return `${fld} eq null`;
        if (f.special === 'off')
            return mask.offTemplate ? `(${fld} ne null and ${mask.offTemplate.replaceAll(mask.field, fld)})` : '';
        const q = mask.norm(f.q);
        if (!q)
            return '';
        if (mask === MASKS.vin)
            return `contains(tolower(${fld}),${lit(q.toLowerCase())})`;
        if (mask === MASKS.plate)
            return `(contains(${fld},${lit(q)}) or contains(tolower(vin),${lit(q.toLowerCase())}))`;
        return `contains(${fld},${lit(q)})`;
    }
    const fmt = formatOf(mask, f.fmt);
    const parts = [];
    let pre = '';
    let stop = false;
    let pos = 0;
    let gi = 0;
    for (const pt of fmt.parts) {
        if (pt.fixed) {
            if (!stop && pre)
                pre += pt.fixed;
            pos += pt.fixed.length;
            continue;
        }
        const sg = f.segs[gi++] || '';
        if (pt.ends) {
            if (sg)
                parts.push(`endswith(${fld},${lit(sg)})`);
        }
        else if (!stop) {
            pre += sg;
            if (sg.length < pt.len)
                stop = true;
        }
        else if (sg) {
            parts.push(`substring(${fld},${pos},${sg.length}) eq ${lit(sg)}`);
        }
        pos += pt.len;
    }
    if (pre)
        parts.unshift(`startswith(${fld},${lit(pre)})`);
    return parts.length > 1 ? `(${parts.join(' and ')})` : parts[0] || '';
}
export function maskSummary(mask, f, t) {
    if (f.free) {
        if (f.special === 'empty')
            return t('pages.colf.empty').toLowerCase();
        if (f.special === 'off')
            return t('pages.colf.offTemplate').toLowerCase();
        return `${t('pages.colf.free').toLowerCase()} «${f.q.trim()}»`;
    }
    const fmt = formatOf(mask, f.fmt);
    if (mask === MASKS.vin) {
        const g = f.segs;
        return [g[0], g.slice(1, 5).some(Boolean) ? '…' : '', g[5] ? `…${g[5]}` : ''].filter(Boolean).join(' ');
    }
    let gi = 0;
    const shown = fmt.parts.map((pt) => pt.fixed || (f.segs[gi++] || '').padEnd(pt.len, '•'));
    return shown.join(mask.sep).replace(/([- ]•+)+$/, '…');
}
const VIN_YEAR = 'ABCDEFGHJKLMNPRSTVWXY123456789';
export const vinYears = (ch) => {
    const i = VIN_YEAR.indexOf(ch);
    return i < 0 ? null : [1980 + i, 2010 + i];
};
