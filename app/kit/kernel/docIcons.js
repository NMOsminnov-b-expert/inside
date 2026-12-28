const icons = {
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 12h8M8 16h5',
    files: 'M8 4q0-2 2-2h7l4 4v10q0 2-2 2h-9q-2 0-2-2z M16 2v5h5 M4 6v14q0 2 2 2h10',
    meta: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z M7 8h.1M11 8h6M7 12h.1M11 12h6M7 16h.1M11 16h4',
    user: 'M15 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 3.3a4 4 0 0 1 0 7.4 M21 21v-2a4 4 0 0 0-3-3.8',
    link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
    building: 'M3 21h18M5 21V4q0-2 2-2h7q2 0 2 2v17M16 9h4v12M9 6h3M9 10h3M9 14h3M9 21v-3h3v3',
    left: 'm14 6-6 6 6 6', right: 'm9 6 6 6-6 6', back: 'M20 12H4m7-7-7 7 7 7',
    search: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5',
    filter: 'M3 5h18M6 12h12m-9 7h6', tick: 'm5 12 4 4L19 6', plus: 'M5 12h14M12 5v14',
    panel: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM10 4v16',
    download: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
    plan: 'M3 3h18v18H3zM3 12h7M8 3v9m7-3v12m0-8h6',
    land: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
    act: 'M7 4H5q-2 0-2 2v14q0 2 2 2h14q2 0 2-2V6q0-2-2-2h-2M8 2h8v5H8zM8 14l3 3 5-6',
    seal: 'M17 9a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM8 13 6 22l6-4 6 4-2-9',
    remove: 'M6 6l12 12M18 6 6 18',
    unlink: 'M10 14l4-4M4 8l-1 1a5 5 0 0 0 7 7l1-1M14 8l1-1a5 5 0 0 1 7 7l-1 1M2 2l20 20',
    vehicle: 'M3 6h12v11H3zM15 9h4l3 4v4h-7M6 17a2 2 0 1 0 4 0M16 17a2 2 0 1 0 4 0',
};
export function icon(key, size = 17) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
}
export function docIcon(type) {
    if (/генплан|земел|участк/i.test(type))
        return 'land';
    if (/план|БТИ/i.test(type))
        return 'plan';
    if (/гос.*акт|свидетельств/i.test(type))
        return 'seal';
    if (/акт/i.test(type))
        return 'act';
    if (/выписк|справк/i.test(type))
        return 'meta';
    if (/решени/i.test(type))
        return 'building';
    return 'file';
}
export function docDate(date) {
    return date?.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3.$2.$1') || '—';
}
