export function parse(hash = location.hash) {
    const raw = String(hash || '').replace(/^#/, '');
    const [pathPart, queryPart] = raw.split('?');
    const segs = pathPart.split('/').filter(Boolean);
    const query = {};
    if (queryPart) {
        queryPart.split('&').filter(Boolean).forEach((pair) => {
            const [k, v] = pair.split('=');
            query[decodeURIComponent(k)] = decodeURIComponent(v || '');
        });
    }
    if (segs[0] === 'archive') {
        return { name: 'docs', id: null, query: { ...query, slice: 'archived' } };
    }
    if (segs[0] === 'docs') {
        return { name: 'docs', id: segs[1] ? decodeURIComponent(segs[1]) : null, query };
    }
    if (segs[0] === 'photos') {
        return { name: 'photos', query };
    }
    if (segs[0] === 'inst') {
        const { node, ...rest } = query;
        return { name: 'cod', query: node ? { ...rest, node: `i${node}` } : rest };
    }
    if (segs[0] === 'cod') {
        return { name: 'cod', query };
    }
    if (segs[0] === 'upvs') {
        return { name: 'upvs', query };
    }
    if (segs[0] === 'approaches' || (segs[0] === 'dict' && segs[1] === 'cost')) {
        return { name: 'cost-dict', query };
    }
    if (segs[0] === 'dict') {
        return { name: 'dict', query };
    }
    if (segs[0] === 'users') {
        return { name: 'users', query };
    }
    if (segs[0] === 'positions') {
        return { name: 'positions', query };
    }
    if (segs[0] === 'distribution')
        return { name: 'distribution', query };
    if (segs[0] === 'inspections')
        return { name: 'inspections', query };
    if (segs[0] === 'inspection-scans')
        return { name: 'inspectionScans', query };
    if (segs[0] === 'bug-reports')
        return { name: 'bug-reports', query };
    if (segs[0] === 'stats') {
        return { name: 'stats', query };
    }
    if (segs[0] === 'notes') {
        return { name: 'notes', query };
    }
    if (segs[0] === 'inbox') {
        return { name: 'inbox', query };
    }
    if (segs[0] === 'work') {
        return { name: 'work', query };
    }
    if (segs[0] === 'valuations') {
        return { name: 'valuations', query };
    }
    if (segs[0] === 'valuation') {
        if (segs[1] === 'card' && segs[2])
            return { name: 'valuation', cardId: decodeURIComponent(segs[2]), id: null, itemId: null, query };
        if (segs[1]) {
            const itemId = segs[2] === 'item' && segs[3] ? decodeURIComponent(segs[3]) : null;
            return { name: 'valuation', cardId: null, id: decodeURIComponent(segs[1]), itemId, query };
        }
    }
    if (segs[0] === 'soon' && segs[1]) {
        return { name: 'soon', section: decodeURIComponent(segs[1]), query };
    }
    if (segs[0] === 'oc' && segs[1]) {
        return {
            name: 'module',
            typeId: decodeURIComponent(segs[1]),
            ocId: segs[2] ? decodeURIComponent(segs[2]) : null,
            rest: segs.slice(3).map(decodeURIComponent),
            query,
        };
    }
    if (!segs.length)
        return { name: 'menu', query };
    return { name: 'notfound', path: '#/' + pathPart.replace(/^\/+/, ''), query };
}
export function build({ typeId, ocId, rest = [], query = {} }) {
    const path = ['oc', typeId, ocId, ...rest].filter((x) => x != null && x !== '').map(encodeURIComponent).join('/');
    const qs = Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
    return '#/' + path + (qs ? '?' + qs : '');
}
export const MENU_HREF = '#/';
let newTabClick = false;
if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
        newTabClick = e.ctrlKey || e.metaKey || e.shiftKey;
        if (newTabClick)
            setTimeout(() => { newTabClick = false; });
    }, true);
}
export function go(href, { replace = false } = {}) {
    if (newTabClick && !replace && String(href).startsWith('#')) {
        newTabClick = false;
        window.open(location.pathname + location.search + href, '_blank', 'noopener');
        return;
    }
    if (replace) {
        history.replaceState(history.state, '', href);
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    else {
        location.hash = href;
    }
}
export function start(onRoute) {
    const fire = () => onRoute(parse());
    window.addEventListener('hashchange', fire);
    if (!location.hash)
        history.replaceState(history.state, '', MENU_HREF);
    fire();
}
export const DICT_HREF = '#/dict';
export const INST_HREF = '#/inst';
export const COD_HREF = '#/cod';
export const DOCS_HREF = '#/docs';
export const PHOTOS_HREF = '#/photos';
export const NOTES_HREF = '#/notes';
export const STATS_HREF = '#/stats';
export const DISTRIBUTION_HREF = '#/distribution';
export const INSPECTIONS_HREF = '#/inspections';
export const INSPECTION_SCANS_HREF = '#/inspection-scans';
export const BUG_REPORTS_HREF = '#/bug-reports';
export const BUG_REPORTS_MINE_HREF = '#/bug-reports?mine=1';
export const INBOX_HREF = '#/inbox';
export const WORK_HREF = '#/work';
export const USERS_HREF = '#/users';
export const POSITIONS_HREF = '#/positions';
export const COST_DICT_HREF = '#/approaches';
export const UPVS_HREF = '#/upvs';
export const VALUATIONS_HREF = '#/valuations';
export const valuationHref = (id, itemId = null) => `#/valuation/${encodeURIComponent(id)}${itemId != null ? `/item/${encodeURIComponent(itemId)}` : ''}`;
const DEPTH = 'insideDepth';
let depth = 0;
let tracking = false;
const hrefAt = new Map();
let registryHref = MENU_HREF;
const isRegistryHash = (hash) => hash === '#/' || hash.startsWith('#/?');
function remember() {
    hrefAt.set(depth, location.hash);
    if (isRegistryHash(location.hash))
        registryHref = location.hash;
}
function stampDepth(value) {
    depth = value;
    history.replaceState({ ...(history.state || {}), [DEPTH]: value }, '', location.href);
}
export function trackHistoryDepth() {
    if (tracking || typeof window === 'undefined')
        return;
    tracking = true;
    const own = history.state && history.state[DEPTH];
    if (typeof own === 'number')
        depth = own;
    else
        stampDepth(0);
    remember();
    window.addEventListener('hashchange', () => {
        const known = history.state && history.state[DEPTH];
        if (typeof known === 'number')
            depth = known;
        else
            stampDepth(depth + 1);
        remember();
    });
}
const REGISTRY_KINDS = ['estate', 'vehicle', 'mechanisms'];
export const VEHICLE_HREF = '#/?tab=vehicle';
export const MECHANISMS_HREF = '#/?tab=mechanisms';
export const normalizeRegistryKind = (tab) => (tab === 'movable' ? 'vehicle' : REGISTRY_KINDS.includes(tab) ? tab : 'estate');
const registryKindOf = (hash) => normalizeRegistryKind((/[?&]tab=([a-z]+)(&|$)/.exec(hash || '') || [])[1]);
export const registryKindOfType = (manifest) => (manifest && manifest.assetKind === 'movable' ? manifest.id : 'estate');
export function registryHrefFor(kind) {
    if (registryKindOf(registryHref) === kind)
        return registryHref;
    return kind === 'estate' ? MENU_HREF : '#/?tab=' + normalizeRegistryKind(kind);
}
export function isPreviousEntry(href) {
    return depth > 0 && hrefAt.get(depth - 1) === href;
}
export function stepsBackTo(href) {
    for (let d = depth - 1; d >= 0; d--)
        if (hrefAt.get(d) === href)
            return depth - d;
    return 0;
}
export function canGoBack() {
    return depth > 0;
}
export function goBack(parentHref) {
    if (canGoBack())
        history.back();
    else if (parentHref)
        go(parentHref, { replace: true });
}
