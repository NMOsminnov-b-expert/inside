import { getFormatLocale, t } from '../localization/index.js';
import { esc } from './dom.js';
import { build } from './router.js';
import { fmtEni } from './fmt.js';
import { registryStageOf, stageOf } from './statusStage.js';
import { statusTone } from './chip.js';
const plurals = new Map();
export function countLabel(kind, count) {
    const locale = getFormatLocale();
    if (!plurals.has(locale))
        plurals.set(locale, new Intl.PluralRules(locale));
    return t(`mobile.card.n.${kind}.${plurals.get(locale).select(count)}`);
}
const GROUPS = [
    ['letters', 'cards.phone.whereLetters'],
    ['land', 'cards.phone.wherePlot'],
    ['mech', 'mobile.card.machines'],
    ['vehicle', 'mobile.card.vehicles'],
    ['other', 'mobile.card.otherItems'],
];
function itemKind(oi) {
    if (['land', 'mech', 'vehicle'].includes(oi.card))
        return oi.card;
    return oi.letter ? 'letters' : 'other';
}
export function itemGroups(items) {
    const groups = GROUPS.map(([kind, key]) => ({ kind, title: t(key), rows: [] }));
    for (const oi of items)
        groups.find((g) => g.kind === itemKind(oi)).rows.push(oi);
    return groups.filter((g) => g.rows.length);
}
export function itemColors(rec) {
    const all = rec.oi?.length ? rec.oi : rec.photoItems || [];
    const ids = all.filter((oi) => itemKind(oi) === 'letters').map((oi) => String(oi.id));
    ids.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const colors = new Map(ids.map((id, i) => [id, String(i % 7)]));
    return (oi) => colors.get(String(oi?.id)) ?? (oi ? itemKind(oi) : 'other');
}
export function itemMark(oi) {
    switch (itemKind(oi)) {
        case 'land': return '▱';
        case 'mech': return '⚙︎';
        case 'vehicle': return t('mobile.card.vehicleMark');
        default: return oi.letter || '⌂';
    }
}
const KIND = {
    estate: ['blue', 'M4 21V8l8-5 8 5v13M9 21v-6h6v6'],
    vehicle: ['violet', 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
    mechanisms: ['amber', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1'],
};
const SHOT = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
export const CHEV = '<span class="ps-ch" aria-hidden="true">›</span>';
const kindOf = (r) => (r.typeIcon === 'vehicle' || r.typeIcon === 'mechanisms' ? r.typeIcon : 'estate');
export function kindTileHTML(r) {
    const [tone, path] = KIND[kindOf(r)];
    return `<span class="ps-sq ps-num" style="--c:var(--tone-${tone})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></span>`;
}
export function ringHTML(n, m, tone = 'blue') {
    const r = 11;
    const len = 2 * Math.PI * r;
    const part = m > 0 ? Math.max(0, Math.min(1, n / m)) : 0;
    return `<svg class="ps-ring" data-tone="${tone}" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="${r}"/>${part ? `<circle class="ps-ring-on" cx="14" cy="14" r="${r}" stroke-dasharray="${(len * part).toFixed(1)} ${len.toFixed(1)}"/>` : ''}</svg>`;
}
export const dotHTML = (on) => `<span class="ps-dot${on ? ' on' : ''}" aria-hidden="true">${on ? CHECK : ''}</span>`;
export const nodeHTML = (mark, state = '') => `<span class="ps-node${state ? ` ${state}` : ''}" aria-hidden="true">${state === 'ok' ? CHECK : mark}</span>`;
export const nowStepHTML = (mark, card) => `<div class="ps-nowstep">${nodeHTML(mark, 'now')}${card}</div>`;
export const groupHeadHTML = (label, count = '') => `<h3 class="ps-h">${esc(label)}${count === '' ? '' : `<b>${esc(String(count))}</b>`}</h3>`;
export function groupSiteCards(root, siteSel) {
    const cards = [...root.querySelectorAll('.card')].filter((c) => !c.hidden && c.querySelector(':scope > .card-head .card-idx'));
    const box = cards[0]?.parentElement;
    const site = cards.filter((c) => c.matches(siteSel));
    if (!box || !site.length || cards.some((c) => c.parentElement !== box))
        return;
    const rest = cards.filter((c) => !site.includes(c));
    box.classList.add('mv-grouped');
    [[site, 'mobile.task.onSite'], [rest, 'mobile.task.byDocs']].forEach(([list, label]) => {
        if (!list.length)
            return;
        const head = document.createElement('template');
        head.innerHTML = groupHeadHTML(t(label));
        head.content.firstElementChild.classList.add('mv-gh');
        box.append(head.content, ...list);
        list[0].classList.add('mv-g1');
        list[list.length - 1].classList.add('mv-g9');
    });
}
const STREET = /(^|\s)(ул|улица|пр|пр-т|просп|проспект|пер|бул|б-р|мкр|мкрн|ш|тракт|проезд)\.?(\s|$)/i;
const AREA = /^(мкр|мкрн)\.?\s/i;
export function splitAddress(title, city = '') {
    const parts = String(title || '').split(',').map((p) => p.trim()).filter(Boolean);
    const place = [];
    const beforeStreet = (p) => (AREA.test(p) && parts.slice(1).some((x) => STREET.test(x) && !AREA.test(x)))
        || (!city && !/\d/.test(p) && !STREET.test(p) && parts.some((x) => STREET.test(x)));
    const isPlace = (p) => beforeStreet(p) || p.toLocaleLowerCase() === String(city).trim().toLocaleLowerCase()
        || /(^|\s)(р-н|район|обл\.?|область|г\.)$/i.test(p) || /^(г\.|с\.)\s/i.test(p);
    while (parts.length > 1 && isPlace(parts[0]))
        place.push(parts.shift());
    return { street: parts.join(', '), place: place.join(', ') };
}
export const glueAddress = (s) => String(s || '').replace(/(^|[\s(])(д|кв|ул|пр|пер|корп|стр|с|г)\. (?=\S)/g, '$1$2.\u00a0');
export function shortPlace(place) {
    const parts = String(place || '').split(',').map((p) => p.trim()).filter(Boolean);
    const own = parts.filter((p) => !/(^|\s)(р-н|район|обл\.?|область)$/i.test(p));
    const bare = (p) => p.replace(/^(г|с)\.\s*|\s+(г|с)\.$/gi, '').toLocaleLowerCase();
    const once = own.filter((p, i) => !own.slice(i + 1).some((x) => bare(x) === bare(p)));
    return (once.length ? once : parts.slice(-1)).join(', ');
}
const PLURAL = new Intl.PluralRules('ru');
const docsWord = (n) => t(`mobile.card.n.docs.${PLURAL.select(n)}`);
export const docsLabel = (n) => `${n} ${docsWord(n)}`;
export function tripFacts(r) {
    const kind = kindOf(r);
    const addr = kind === 'estate' ? splitAddress(r.title, r.city) : null;
    const title = kind === 'estate' ? (addr.street || t('cards.noAddress')) : (r.title || r.typeLabel || '');
    const id = kind === 'estate' ? fmtEni(r.eni) : kind === 'vehicle' ? (r.regNo || r.vin) : (r.totals?.positions ? t('mobile.trips.positions', { n: r.totals.positions }) : '');
    const where = kind === 'estate' ? (addr.place || r.city) : r.institution;
    const photos = r.metrics?.photos || 0;
    const docs = r.metrics?.docs || 0;
    return { kind, title, id, where, photos, docs,
        counts: [t('cards.phone.photos', { n: photos }), docsLabel(docs)].join(' · ') };
}
export function stageTileHTML(r) {
    const st = registryStageOf(r) || stageOf(r.statusId, false, r);
    if (!st)
        return null;
    const n = st.fork === 19 ? st.of : st.at + 1;
    return `<span class="ps-stage" style="--ring:var(--tone-${statusTone(r.statusId).tone})" role="img" aria-label="${esc(t('mobile.today.stage', { n, m: st.of }))}">${ringHTML(n, st.of)}<b>${n}/${st.of}</b></span>`;
}
export function tripRowHTML(r, { done = false, note = '', stage = false } = {}) {
    const f = tripFacts(r);
    const href = build({ typeId: r.typeId, ocId: String(r.id), rest: [], query: {} });
    const noAddress = f.kind === 'estate' && f.id && f.title === t('cards.noAddress');
    const sub = [noAddress ? [r.typeLabel, stage ? '' : f.title].filter(Boolean).join(' · ') : f.where || (r.typeLabel !== f.title ? r.typeLabel : ''), note].filter(Boolean).join(' · ');
    return `<button type="button" class="ps-r ps-trip" data-go="${esc(href)}" data-row="${esc(`${r.typeId}|${r.id}`)}">
    ${(stage && stageTileHTML(r)) || kindTileHTML(r)}
    <span class="ps-tx"><b>${esc(noAddress ? f.id : glueAddress(f.title))}</b>${f.id && !noAddress ? `<small class="ps-id">${esc(f.id)}</small>` : ''}${sub ? `<small>${esc(sub)}</small>` : ''}${!done && r.returnReason ? `<small class="ps-trip-return">${esc(t('cards.returned'))} · ${esc(r.returnReason)}</small>` : ''}</span>
    ${done ? dotHTML(true) : stage ? '' : `<span class="pc-ln${f.photos ? '' : ' none'}" aria-label="${esc(t('cards.phone.photos', { n: f.photos }))}">${SHOT}${f.photos}</span>`}
    ${CHEV}</button>`;
}
