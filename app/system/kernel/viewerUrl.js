const KEYS = ['open', 'file', 'page', 'cat', 'cmp'];
export function parseViewerOpen(query) {
    const raw = String((query && query.open) || '');
    const m = /^(doc|photo):(.+)$/.exec(raw);
    if (!m)
        return null;
    if (m[1] === 'photo')
        return { kind: 'photo', id: m[2], cat: query.cat === '1' };
    const page = parseInt(query.page, 10);
    return {
        kind: 'doc',
        id: m[2],
        file: query.file ? String(query.file) : null,
        page: page > 0 ? page : 1,
        ...(query.cmp ? { cmp: String(query.cmp) } : {}),
    };
}
export function withViewerOpen(query, open) {
    const out = {};
    Object.entries(query || {}).forEach(([k, v]) => { if (!KEYS.includes(k))
        out[k] = v; });
    if (!open)
        return out;
    out.open = `${open.kind}:${open.id}`;
    if (open.kind === 'doc') {
        if (open.file)
            out.file = String(open.file);
        if (open.page > 1)
            out.page = String(open.page);
        if (open.cmp)
            out.cmp = String(open.cmp);
    }
    else if (open.cat) {
        out.cat = '1';
    }
    return out;
}
export function sameViewerOpen(a, b) {
    if (!a || !b)
        return !a && !b;
    return a.kind === b.kind && String(a.id) === String(b.id)
        && (a.kind === 'photo' ? !!a.cat === !!b.cat : String(a.file || '') === String(b.file || '') && (a.page || 1) === (b.page || 1)
            && String(a.cmp || '') === String(b.cmp || ''));
}
function queryString(query) {
    return Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
}
export function writeViewerOpen(route, open) {
    const next = withViewerOpen(route.query, open);
    const path = String(location.hash || '').replace(/^#/, '').split('?')[0];
    const qs = queryString(next);
    const href = '#' + path + (qs ? '?' + qs : '');
    Object.keys(route.query).forEach((k) => { if (!(k in next))
        delete route.query[k]; });
    Object.assign(route.query, next);
    if (href !== location.hash)
        history.replaceState(history.state, '', href);
}
export function findDoc(docs, id) {
    return (docs || []).find((d) => String(d.id) === String(id)) || null;
}
export function findPhoto(ois, id) {
    for (const oi of ois || []) {
        for (const [cat, files] of Object.entries(oi.photoFiles || {})) {
            const i = (files || []).findIndex((f) => f && String(f.docId) === String(id));
            if (i >= 0 && i < ((oi.photos || {})[cat] || 0))
                return { oi, cat, i };
        }
    }
    return null;
}
