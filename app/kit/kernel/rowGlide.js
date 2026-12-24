import { glideRows, motionCalm } from './motion.js';
const ROW = '.dtbl-tr, [data-row]';
const KEYS = ['row', 'user', 'id', 'noteId', 'key'];
const places = new Map();
const runs = new Map();
const keyOf = (el) => {
    for (const k of KEYS)
        if (el.dataset[k])
            return el.dataset[k];
    return null;
};
const listId = (box) => `${document.body.dataset.page || ''}|${box.className}`;
function placesOf(box, rows) {
    const base = (box.parentElement || box).getBoundingClientRect().top;
    const map = new Map();
    rows.forEach((el) => {
        const key = keyOf(el);
        if (key)
            map.set(key, el.getBoundingClientRect().top - base);
    });
    return map;
}
function settle(box) {
    if (box.closest('[data-no-row-glide]'))
        return;
    const rows = [...box.children].filter((el) => el.matches(ROW));
    if (!rows.length)
        return;
    const id = listId(box);
    const now = placesOf(box, rows);
    if (!now.size)
        return;
    const was = places.get(id);
    places.set(id, now);
    if (!was || motionCalm())
        return;
    const run = runs.get(id);
    const shiftOf = (el) => {
        const key = keyOf(el);
        return key && was.has(key) ? was.get(key) - now.get(key) : null;
    };
    const moved = rows.some((el) => Math.abs(shiftOf(el) ?? 0) >= 1);
    if (moved) {
        const duration = glideRows(rows, shiftOf);
        if (duration)
            runs.set(id, { at: performance.now(), duration, shiftOf });
        return;
    }
    if (run) {
        const elapsed = performance.now() - run.at;
        if (elapsed < run.duration)
            glideRows(rows, run.shiftOf, elapsed);
        else
            runs.delete(id);
    }
}
export function installRowGlide(root = document.body) {
    if (typeof MutationObserver === 'undefined')
        return () => { };
    const observer = new MutationObserver((records) => {
        const boxes = new Set();
        for (const r of records) {
            if (r.type !== 'childList')
                continue;
            const t = r.target;
            if (!(t instanceof Element))
                continue;
            if ([...r.addedNodes].some((n) => n instanceof Element && n.matches(ROW)))
                boxes.add(t);
            else
                r.addedNodes.forEach((n) => {
                    if (!(n instanceof Element))
                        return;
                    n.querySelectorAll(ROW).forEach((row) => row.parentElement && boxes.add(row.parentElement));
                });
        }
        boxes.forEach(settle);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
}
