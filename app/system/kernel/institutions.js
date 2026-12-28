import { t as translate } from '../localization/index.js';
import { onMetadataInvalidated } from './metadata.js';
import { listQuery, apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api.js';
import { diffOps, withVersion, isStaleRecord } from './recordVersion.js';
let roles = null;
let users = null;
let staffGeneration = 0;
onMetadataInvalidated(() => {
    staffGeneration += 1;
    roles = null;
    users = null;
});
const USERS_PAGE = 200;
async function allUsers() {
    const rows = [];
    for (let skip = 0;; skip += USERS_PAGE) {
        const body = await apiGet(`/users?${listQuery({ top: USERS_PAGE, skip })}`);
        const items = body.items || [];
        rows.push(...items);
        const total = ((body.metadata || {}).pagination || {}).total_count;
        if (items.length < USERS_PAGE || (total != null && rows.length >= total))
            break;
    }
    return { items: rows };
}
export function ensureStaffSources() {
    if (roles && users)
        return Promise.resolve({ roles, users });
    const current = staffGeneration;
    return Promise.all([
        apiGet('/dictionaries/Role/values'),
        allUsers(),
    ]).then(([r, u]) => {
        if (current !== staffGeneration)
            throw new Error(translate('cards.staffUpdated'));
        const FIXED = ['Оператор ЦОД', 'От учреждения'];
        roles = FIXED
            .map((name) => (r.values || []).find((v) => v.name === name))
            .filter(Boolean)
            .map((v) => ({ id: v.id, name: v.name }));
        users = (u.items || []).map((i) => ({ id: i.id, name: i.name, login: i.login, mask: i.roles_mask }));
        return { roles, users };
    });
}
export function staffRoles() { return roles || []; }
export function staffUsers() { return users || []; }
const listeners = new Set();
export function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
function notify() {
    listeners.forEach((fn) => fn());
}
let list = [];
let loaded = false;
let loading = false;
let listError = null;
let pending = null;
export function isLoading() { return loading; }
export function error() { return listError; }
export function otherInstitution() {
    return list.find((i) => i.system) || null;
}
export function allNodes() {
    if (!loaded && !loading)
        load();
    return list;
}
export function ensureNodes() {
    if (loaded)
        return Promise.resolve(list);
    return pending || load();
}
function load() {
    loading = true;
    listError = null;
    pending = apiGet('/institutions')
        .then((body) => {
        list = (body.items || []).map((i) => ({
            id: i.id,
            name: i.name,
            originalName: i.original_name || i.name,
            system: !!i.system,
            superiorId: i.superior_id || null,
            code: String(i.code ?? (i.data && i.data.code) ?? ''),
            codeLevel: i.code_level ?? (i.data && i.data.code_level) ?? null,
            region: i.region || null,
            district: i.district || null,
            city: i.city || null,
            version: i.version || null,
            cardCount: i.card_count || 0,
            branchCount: i.branch_card_count || 0,
            staff: (i.staff || []).map((s) => ({
                roleId: s.role.id,
                role: s.role.name,
                userId: s.user.id,
                user: s.user.name,
                inheritedFrom: s.inherited_from ? s.inherited_from.name : null,
            })),
        })).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
        loaded = true;
    })
        .catch((e) => { listError = e; loaded = true; })
        .finally(() => { loading = false; pending = null; notify(); });
    return pending;
}
function reload() {
    loaded = false;
    loading = false;
    return load();
}
export function refreshInstitutions() {
    return reload();
}
export function getNode(id) {
    return allNodes().find((n) => n.id === id) || null;
}
export function rootNodes() {
    return allNodes().filter((n) => !n.superiorId || !getNode(n.superiorId));
}
export function childrenOf(id) {
    return allNodes().filter((n) => n.superiorId === id);
}
export function pathOf(id) {
    const path = [];
    let cur = getNode(id);
    let hops = 0;
    while (cur && hops++ < 64) {
        path.unshift(cur);
        cur = cur.superiorId ? getNode(cur.superiorId) : null;
    }
    return path;
}
export function subtreeOf(id) {
    const out = [];
    const walk = (node) => {
        if (!node)
            return;
        out.push(node);
        childrenOf(node.id).forEach(walk);
    };
    walk(getNode(id));
    return out;
}
export function matches(node, q) {
    const needle = (q || '').trim().toLowerCase();
    if (!needle)
        return true;
    return subtreeOf(node.id).some((n) => n.name.toLowerCase().includes(needle)
        || (n.region && n.region.name.toLowerCase().includes(needle)));
}
export function createNode({ name, superiorId = null, regionId = null, districtId = null, cityId = null }) {
    return apiPost('/institutions', {
        name,
        superior_id: superiorId,
        region_id: regionId,
        district_id: districtId,
        city_id: cityId,
    }).then((row) => reload().then(() => row));
}
const PATCH_FIELDS = { name: 'name', superior_id: 'superiorId', region_id: 'regionId', district_id: 'districtId', city_id: 'cityId' };
export function updateNode(id, { name, superiorId = null, regionId = null, districtId = null, cityId = null }) {
    const node = getNode(id);
    const was = node ? {
        name: node.originalName, superiorId: node.superiorId, regionId: node.region ? node.region.id : null,
        districtId: node.district ? node.district.id : null, cityId: node.city ? node.city.id : null,
    } : {};
    const patch = withVersion(node && node.version, diffOps(was, { name, superiorId, regionId, districtId, cityId }, PATCH_FIELDS));
    if (!patch)
        return Promise.resolve(null);
    return apiPatch(`/institutions/${id}`, patch)
        .then((row) => reload().then(() => row))
        .catch((e) => {
        if (isStaleRecord(e))
            return reload().then(() => { throw e; });
        throw e;
    });
}
export function removeNode(id) {
    return apiDelete(`/institutions/${id}`).then(() => reload());
}
export function setStaff(id, roleId, userId) {
    return apiPut(`/institutions/${id}/staff`, { role_id: roleId, user_id: userId })
        .then(() => reload());
}
export function fillPreview(id, roleId) {
    return apiGet(`/institutions/${id}/staff/${roleId}/fill`);
}
export function fillApply(id, roleId) {
    return apiPost(`/institutions/${id}/staff/${roleId}/fill`, {});
}
export function staffGaps(nodes, roleIds) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const missing = new Map(nodes.map((n) => [n.id,
        roleIds.filter((r) => !n.staff.some((s) => s.roleId === r))]));
    const out = new Map();
    nodes.forEach((n) => {
        const miss = missing.get(n.id);
        if (!miss.length)
            return;
        const origin = {};
        miss.forEach((r) => {
            let at = n;
            let hops = 0;
            for (let up = byId.get(at.superiorId); up && missing.get(up.id).includes(r) && hops++ < 64; up = byId.get(up.superiorId))
                at = up;
            origin[r] = at.id;
        });
        out.set(n.id, { missing: miss, starts: miss.filter((r) => origin[r] === n.id), origin });
    });
    return out;
}
