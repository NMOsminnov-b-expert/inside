import { t } from '../localization/index.js';
import { dictionaryLabel } from './dictionaryLabels.js';
import { esc } from './dom.js';
const TONES = ['blue', 'teal', 'amber', 'violet', 'slate', 'rose'];
const STATUS_TONE = new Map([
    [11, { tone: 'amber' }],
    [24, { tone: 'blue', ring: true }],
    [26, { tone: 'blue', ring: true }],
    [25, { tone: 'blue', ring: true }],
    [12, { tone: 'blue', ring: true }],
    [21, { tone: 'violet', ring: true }],
    [13, { tone: 'violet' }],
    [14, { tone: 'blue' }],
    [16, { tone: 'teal' }],
    [17, { tone: 'rose' }],
    [22, { tone: 'teal', ring: true }],
    [23, { tone: 'amber', ring: true }],
    [19, { tone: 'slate' }],
    [20, { tone: 'green' }],
]);
export function statusTone(id) {
    return STATUS_TONE.get(Number(id)) || { tone: 'slate' };
}
const DOC_TONE = {
    Техпаспорт: 'blue',
    ПУД: 'violet',
    'Гос. акт на землю': 'teal',
    'Акт осмотра': 'amber',
    Прочее: 'slate',
};
export function toneOf(name) {
    const key = String(name || '').trim();
    if (!key)
        return 'slate';
    if (DOC_TONE[key])
        return DOC_TONE[key];
    let h = 0;
    for (let i = 0; i < key.length; i += 1)
        h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return TONES[h % TONES.length];
}
export function chipHTML(label, { tone = 'slate', ring = false, dot = false, title } = {}) {
    const text = label == null || label === '' ? '—' : String(label);
    const cls = `chip chip-${tone}${ring ? ' chip-ring' : ''}`;
    return `<span class="${cls}" title="${esc(title || text)}">${dot ? '<i></i>' : ''}<span class="chip-txt">${esc(text)}</span></span>`;
}
const ROLE_TONE = [
    [/оператор\s*цод/i, 'blue'],
    [/осмотрщик/i, 'amber'],
    [/оценщик/i, 'teal'],
    [/учреждени/i, 'slate'],
    [/администратор/i, 'violet'],
    [/проверяющ/i, 'green'],
    [/юрист/i, 'rose'],
];
const ROLE_KEY_TONE = { cod: 'blue', codChief: 'blue', op: 'teal', insp: 'amber', appr: 'teal', gov: 'slate', admin: 'violet', reviewer: 'green', lawyer: 'rose' };
export function roleTone(name) {
    if (ROLE_KEY_TONE[name])
        return ROLE_KEY_TONE[name];
    const hit = ROLE_TONE.find(([re]) => re.test(String(name || '')));
    return hit ? hit[1] : 'slate';
}
const STATUS_KEYS = {
    11: 'statusFilling', 24: 'statusMlCheck', 26: 'statusOiOnCheck', 25: 'statusOiCertified', 12: 'statusVerifiedDocs', 21: 'statusSentInspection',
    13: 'statusInspected', 14: 'statusVerifiedInspection', 16: 'statusReady',
    17: 'statusExcluded', 22: 'statusAppraising', 23: 'statusReview',
    19: 'statusArchived', 20: 'statusAppraised',
};
const SHORT_KEYS = {
    11: 'filling', 24: 'afterMl', 26: 'oiOnCheck', 25: 'oiCertified', 12: 'verified', 21: 'onInspection', 13: 'inspected', 14: 'checked',
    16: 'ready', 17: 'excluded', 22: 'appraising', 23: 'review', 19: 'archived', 20: 'appraised',
};
export function cardStatusShort(id, canonical = '') {
    const key = SHORT_KEYS[id];
    return key ? t(`cards.short.${key}`) : cardStatusLabel(id, canonical);
}
export function cardStatusLabel(id, canonical = '') {
    const localized = dictionaryLabel('StatusOc', canonical);
    if (localized !== canonical)
        return localized;
    const key = STATUS_KEYS[id];
    return key ? t(`cards.${key}`) : canonical;
}
