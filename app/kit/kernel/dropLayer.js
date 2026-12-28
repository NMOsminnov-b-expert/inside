const LIFT = '398';
const PLATE_LIFT = '399';
const DROP = '.ms-drop';
const DD = '.dd';
const lifted = new Map();
const byDrop = new Map();
function makesLayer(el) {
    const s = getComputedStyle(el);
    if (s.position === 'fixed' || s.position === 'sticky')
        return true;
    if (s.position !== 'static' && s.zIndex !== 'auto')
        return true;
    return (s.transform && s.transform !== 'none')
        || (s.filter && s.filter !== 'none')
        || (s.backdropFilter && s.backdropFilter !== 'none')
        || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none')
        || Number(s.opacity) < 1
        || s.isolation === 'isolate'
        || /transform|opacity|filter/.test(s.willChange || '');
}
export function liftDrop(drop) {
    if (byDrop.has(drop))
        return;
    const chain = [];
    for (let el = drop.parentElement; el && el !== document.body; el = el.parentElement) {
        if (!makesLayer(el))
            continue;
        let rec = lifted.get(el);
        if (!rec) {
            rec = { count: 0, z: el.style.zIndex, position: el.style.position };
            if (getComputedStyle(el).position === 'static')
                el.style.position = 'relative';
            el.style.zIndex = LIFT;
            lifted.set(el, rec);
        }
        rec.count++;
        chain.push(el);
        const plate = el.classList.contains('plate-row-shaped') ? el.previousElementSibling : null;
        if (plate && plate.classList.contains('plate')) {
            let prec = lifted.get(plate);
            if (!prec) {
                prec = { count: 0, z: plate.style.zIndex, position: plate.style.position };
                if (getComputedStyle(plate).position === 'static')
                    plate.style.position = 'relative';
                plate.style.zIndex = PLATE_LIFT;
                lifted.set(plate, prec);
            }
            prec.count++;
            chain.push(plate);
        }
    }
    byDrop.set(drop, chain);
}
export function releaseLift(drop) {
    const chain = byDrop.get(drop);
    if (!chain)
        return;
    byDrop.delete(drop);
    chain.forEach((el) => {
        const rec = lifted.get(el);
        if (!rec || --rec.count > 0)
            return;
        el.style.zIndex = rec.z;
        el.style.position = rec.position;
        lifted.delete(el);
    });
}
const isOpen = (el) => (el.matches(DROP) ? !el.hidden && el.isConnected
    : el.classList.contains('open') || el.classList.contains('dd-leaving'));
function sync(el) {
    if (isOpen(el))
        liftDrop(el);
    else
        releaseLift(el);
}
export function installDropLayer() {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined')
        return;
    new MutationObserver((records) => {
        records.forEach((rec) => {
            const el = rec.target;
            if (rec.type === 'attributes' && el instanceof HTMLElement && (el.matches(DROP) || el.matches(DD)))
                sync(el);
        });
        if (!records.some((r) => r.type === 'childList'))
            return;
        byDrop.forEach((_, drop) => { if (!drop.isConnected)
            releaseLift(drop); });
        document.querySelectorAll(`${DROP}:not([hidden]), ${DD}.open`).forEach(liftDrop);
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['hidden', 'class'], subtree: true, childList: true });
}
