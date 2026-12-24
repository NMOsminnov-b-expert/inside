const listeners = new Set();
export function onMetadataInvalidated(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
export function invalidateMetadata(reason = 'dictionary') {
    listeners.forEach((fn) => fn(reason));
}
