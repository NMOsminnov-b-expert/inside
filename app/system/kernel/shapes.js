const PATHS = {
    sq: '<rect class="shape" x="12" y="3" width="24" height="24"/>',
    rect: '<rect class="shape" x="4" y="6" width="40" height="18"/>',
    nrect: '<path class="shape" d="M5 6 L42 4 L40 25 L7 24 Z"/>',
    trap: '<path class="shape" d="M14 5 L32 5 L43 25 L4 25 Z"/>',
    long: '<path class="shape" d="M2 11 L46 10 L46 18 L2 19 Z"/>',
    poly: '<path class="shape" d="M8 9 L22 3 L37 6 L44 16 L33 27 L13 25 L5 19 Z"/>',
    lt: '<path class="shape" d="M3 3 L10 3 L10 20 L20 20 L20 27 L3 27 Z"/><path class="shape" d="M25 3 L45 3 L45 10 L39 10 L39 27 L31 27 L31 10 L25 10 Z"/>',
    tri: '<path class="shape" d="M24 3 L44 27 L4 27 Z"/>',
    other: '<rect class="shape other" x="6" y="3" width="36" height="24" rx="3"/><text x="24" y="20" text-anchor="middle" font-size="13" fill="currentColor" opacity=".55">?</text>',
};
const LAND_FORM = {
    250000: 'sq', 250001: 'rect', 250002: 'nrect', 250003: 'trap', 250004: 'long',
    250007: 'poly', 250006: 'lt', 250010: 'tri', 250011: 'other',
};
export const landFormShape = (id) => LAND_FORM[id] || '';
export function shapeSVG(key, width = 48, height = 30) {
    const paths = PATHS[key];
    return paths ? `<svg class="shape-svg" viewBox="0 0 48 30" width="${width}" height="${height}" aria-hidden="true" focusable="false">${paths}</svg>` : '';
}
