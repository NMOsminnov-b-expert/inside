const SVG = {
    'residential-house': '<path d="M2 7.2 8 2.4l6 4.8"/><path d="M3.4 6.6V13h9.2V6.6"/><path d="M6.6 13V9.4h2.8V13"/>',
    apartment: '<rect x="2.6" y="2.6" width="10.8" height="10.8" rx="1.2"/><path d="M2.6 8h10.8M8 2.6v10.8"/><rect x="8.9" y="8.9" width="3.6" height="3.6" rx=".6" fill="currentColor" stroke="none"/>',
    civil: '<path d="M2 6 8 2.6 14 6"/><path d="M3.4 13h9.2"/><path d="M4.8 6.4V12M8 6.4V12M11.2 6.4V12"/>',
    'land-plot': '<path d="M2.2 5.4 8 2.6l5.8 2.8-5.8 2.8z"/><path d="M2.2 5.4v5.2L8 13.4l5.8-2.8V5.4"/><path d="M8 8.2v5.2"/>',
    mechanisms: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v2M8 12.2v2M1.8 8h2M12.2 8h2M3.6 3.6l1.4 1.4M11 11l1.4 1.4M3.6 12.4 5 11M11 5l1.4-1.4"/>',
    vehicle: '<path d="M1.8 10.6V5.4h7.4v5.2M9.2 7h3l2 2.2v1.4"/><circle cx="4.6" cy="11.4" r="1.4"/><circle cx="11.4" cy="11.4" r="1.4"/>',
};
const TONE = {
    'residential-house': 'teal',
    apartment: 'blue',
    civil: 'violet',
    'land-plot': 'green',
    mechanisms: 'slate',
    vehicle: 'violet',
};
export function typeIconHTML(id, { title } = {}) {
    const path = SVG[id];
    const tone = TONE[id] || 'slate';
    return `<span class="reg-ico tone-${tone}"${title ? ` title="${title}"` : ''}>${path
        ? `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
        : ''}</span>`;
}
const INST = {
    head: '<path d="M4.4 6.6a3.6 3.6 0 0 1 7.2 0"/><path d="M8 1.6V3"/><path d="M2.6 6.8h10.8M2.4 13.4h11.2"/><path d="M4.6 7.2V13M8 7.2V13M11.4 7.2V13"/>',
    one: '<path d="M5.4 7.6a2.6 2.6 0 0 1 5.2 0"/><path d="M3.8 7.8h8.4M3.6 13.2h8.8"/><path d="M5.6 8.2v4.6M10.4 8.2v4.6"/>',
};
export function instIconHTML(head, title) {
    return `<span class="inst-ico${head ? ' head' : ''}"${title ? ` title="${title}"` : ''}><svg viewBox="0 0 16 16" fill="none"
    stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${INST[head ? 'head' : 'one']}</svg></span>`;
}
