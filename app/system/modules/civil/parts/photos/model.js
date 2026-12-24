import { t as translate } from '../../../../localization/index.js';
import { norm } from '../../../../kernel/fmt.js';
import { LETTERS } from '../../../../kernel/letters.js';
import { photoCatKeys } from '../../../../kernel/photoFloors.js';
export function photoFileAt(oi, cat, i) {
    const arr = ((oi && oi.photoFiles) || {})[cat];
    return (arr && arr[i]) || null;
}
export function addPhotoFile(oi, cat, file) {
    oi.photos = oi.photos || {};
    oi.photoFiles = oi.photoFiles || {};
    const arr = (oi.photoFiles[cat] = oi.photoFiles[cat] || []);
    const count = oi.photos[cat] || 0;
    while (arr.length < count)
        arr.push(null);
    arr.push(file);
    oi.photos[cat] = count + 1;
}
export function movePhotoFile(src, dst, cat, i) {
    const from = ((src.photoFiles || {})[cat]) || [];
    const file = from[i] || null;
    if (from.length > i)
        from.splice(i, 1);
    if (!file)
        return;
    dst.photoFiles = dst.photoFiles || {};
    const to = (dst.photoFiles[cat] = dst.photoFiles[cat] || []);
    while (to.length < ((dst.photos || {})[cat] || 0) - 1)
        to.push(null);
    to.push(file);
}
const shownCats = (oi) => photoCatKeys(oi, Object.keys(oi.photos)).filter((c) => Number(oi.photos[c]) > 0);
export function photoPages(oi) {
    const arr = [];
    if (!oi || !oi.photos)
        return arr;
    shownCats(oi).forEach((cat) => {
        for (let i = 0; i < oi.photos[cat]; i++)
            arr.push({ cat: cat, i: i });
    });
    return arr;
}
export function photoGroups(oi) {
    if (!oi || !oi.photos)
        return [];
    return shownCats(oi).map((c) => ({
        cat: c,
        items: Array.from({ length: oi.photos[c] }, (_, i) => ({ cat: c, i: i })),
    }));
}
const LIT_WORD = /^лит(?:е|ер|ера|еры)?$/;
const LIT_GLUED = /^лит(?:ера?|е)?([а-я])$/;
function extractLetterRef(qn) {
    let tokens = qn.split(/\s+/).filter(Boolean);
    let litAsked = false;
    let letter = null;
    const glued = tokens.length ? tokens[0].match(LIT_GLUED) : null;
    if (glued) {
        litAsked = true;
        letter = glued[1].toUpperCase();
        tokens = tokens.slice(1);
    }
    else if (tokens.length && LIT_WORD.test(tokens[0])) {
        litAsked = true;
        tokens = tokens.slice(1);
    }
    const first = tokens[0] || '';
    if (!letter && first.length === 1 && LETTERS.includes(first.toUpperCase())
        && (litAsked || tokens.length > 1)) {
        letter = first.toUpperCase();
        tokens = tokens.slice(1);
    }
    return { litAsked, letter, words: tokens };
}
export function photoMatches(oi, cat, idx, q) {
    if (!q || !q.trim())
        return true;
    const qn = norm(q).trim();
    const { litAsked, letter, words } = extractLetterRef(qn);
    const own = oi.card === 'land' ? '' : (oi.letter || '');
    if (litAsked && !own)
        return false;
    if (letter && letter !== own.toUpperCase())
        return false;
    if (!words.length)
        return true;
    const hay = norm(translate('cards.photoCountSummary', { value1: own, value2: oi.name, value3: cat }));
    const tokens = hay.split(/\s+/).filter(Boolean);
    return words.some((w) => (w.length > 2 ? hay.includes(w) : tokens.some((t) => t.startsWith(w))));
}
