const views = new Map();
export function officeState(host, url) {
    const key = (host?.closest('#reader-right, [data-cmp-stage]') ? 'right:' : 'left:') + url;
    if (!views.has(key)) {
        if (views.size >= 20)
            views.delete(views.keys().next().value);
        views.set(key, { sheet: 0, page: 0, query: '', hit: 0, row: null, col: 0, start: 0 });
    }
    return views.get(key);
}
