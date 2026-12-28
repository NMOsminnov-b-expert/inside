import { apiGet } from './api.js';
let rows = [];
let pending = null;
let loaded = false;
const listeners = new Set();
const key = (point, value, code) => `${point}\u0001${value}\u0001${code}`;
let scalar = new Map();
let stepped = new Map();
function index(list) {
    scalar = new Map();
    stepped = new Map();
    list.forEach((r) => {
        const amount = Number(r.amount);
        if (r.code === 'height') {
            const k = key(r.data_point_code, r.value_name, r.code);
            const steps = stepped.get(k) || [];
            steps.push([r.bound == null ? Infinity : Number(r.bound), amount]);
            stepped.set(k, steps);
        }
        else {
            scalar.set(key(r.data_point_code, r.value_name, r.code), amount);
        }
    });
    stepped.forEach((steps) => steps.sort((a, b) => a[0] - b[0]));
}
export function setCoefficients(list) {
    rows = Array.isArray(list) ? list : [];
    index(rows);
    loaded = true;
    listeners.forEach((fn) => fn());
}
export function ensureCoefficients() {
    if (loaded)
        return Promise.resolve();
    if (pending)
        return pending;
    pending = apiGet('/value-coefficients')
        .then((body) => setCoefficients(body?.items))
        .finally(() => { pending = null; });
    return pending;
}
export function onCoefficients(fn) {
    listeners.add(fn);
    if (loaded)
        fn();
}
export function coefficient(point, value, code) {
    const v = scalar.get(key(point, value, code));
    return typeof v === 'number' ? v : null;
}
export function coefficientSteps(point, value, code) {
    return (stepped.get(key(point, value, code)) || []).map((s) => s.slice());
}
