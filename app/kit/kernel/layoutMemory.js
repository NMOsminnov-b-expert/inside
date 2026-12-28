const prefix = 'inside.layout.';
export function loadLayout(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(prefix + key));
        if (typeof fallback === 'boolean')
            return typeof value === 'boolean' ? value : fallback;
        if (!value || typeof value !== 'object' || Array.isArray(value))
            return { ...fallback };
        return { ...fallback, ...Object.fromEntries(Object.entries(value).filter(([, v]) => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && v > 0))) };
    }
    catch {
        return typeof fallback === 'object' ? { ...fallback } : fallback;
    }
}
export function saveLayout(key, value) {
    try {
        localStorage.setItem(prefix + key, JSON.stringify(value));
    }
    catch { }
}
