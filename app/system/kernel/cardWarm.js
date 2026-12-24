import { apiGet } from './api.js';
import { getType } from './registry.js';
import { parse } from './router.js';
const WARM_MS = 4000;
const warm = new Map();
export function warmRefs() {
    import('./institutions.js').then((m) => m.ensureNodes()).catch(() => { });
    import('./subordination.js').then((m) => m.ensureSubordination()).catch(() => { });
}
export function warmCard(typeId, id) {
    const type = getType(typeId);
    const key = String(id ?? '');
    if (!type || !/^\d+$/.test(key))
        return;
    const now = performance.now();
    warm.forEach((e, k) => { if (now - e.at > WARM_MS)
        warm.delete(k); });
    if (warm.has(key))
        return;
    const entry = { at: now, card: null, notes: null };
    warm.set(key, entry);
    type.load().catch(() => { });
    warmRefs();
    Promise.all([import('./moduleDictionaries.js'), type.loadRecords()]).then(([{ ensureModuleDictionaries }, records]) => {
        Promise.resolve(ensureModuleDictionaries(type.manifest.id)).catch(() => { });
        const cached = records.loadRecord(key);
        if (cached && !cached.needsReload)
            return;
        entry.card = apiGet(`/cards/${encodeURIComponent(key)}`);
        entry.notes = apiGet(`/cards/${encodeURIComponent(key)}/notes`);
        import('./unassignedPhotos.js').then((m) => m.primeUnassigned(key)).catch(() => { });
        entry.card.catch(() => { });
        entry.notes.catch(() => { });
    }, () => { });
}
export function takeWarm(id) {
    const key = String(id ?? '');
    const e = warm.get(key);
    warm.delete(key);
    return e && performance.now() - e.at <= WARM_MS ? e : null;
}
function targetOf(node) {
    const el = node instanceof Element ? node.closest('[data-row], a[href^="#/oc/"]') : null;
    if (!el)
        return null;
    if (el.dataset.row)
        return el.dataset.row.split('|');
    const r = parse(el.getAttribute('href'));
    return r.name === 'module' && r.ocId ? [r.typeId, r.ocId] : null;
}
export function installCardWarm() {
    document.addEventListener('pointerdown', (e) => {
        if (e.button)
            return;
        const target = targetOf(e.target);
        if (!target)
            return;
        const x = e.clientX;
        const y = e.clientY;
        const fire = () => { stop(); warmCard(target[0], target[1]); };
        const timer = setTimeout(fire, e.pointerType === 'mouse' ? 0 : 70);
        const move = (ev) => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 10)
            stop(); };
        function stop() {
            clearTimeout(timer);
            document.removeEventListener('pointermove', move, true);
            document.removeEventListener('pointerup', fire, true);
            document.removeEventListener('pointercancel', stop, true);
        }
        document.addEventListener('pointermove', move, true);
        document.addEventListener('pointerup', fire, true);
        document.addEventListener('pointercancel', stop, true);
    }, { capture: true, passive: true });
}
