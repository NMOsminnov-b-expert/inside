const byUrl = new Map();
const byFile = new WeakMap();
export const MAX_REMOTE_HASH_MB = 30;
const REMOTE_HASH_TIMEOUT_MS = 20000;
export function canHash() {
    return !!(globalThis.crypto && globalThis.crypto.subtle);
}
async function sha256(blob) {
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
const yieldToUi = () => new Promise((resolve) => { setTimeout(resolve, 0); });
export async function hashOfFile(file) {
    if (!file || !canHash())
        return null;
    if (byFile.has(file))
        return byFile.get(file);
    const job = sha256(file).catch(() => null);
    byFile.set(file, job);
    return job;
}
function hashOfUrl(url) {
    if (!url)
        return Promise.resolve(null);
    if (byUrl.has(url))
        return byUrl.get(url);
    const job = (async () => {
        const abort = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = abort ? setTimeout(() => abort.abort(), REMOTE_HASH_TIMEOUT_MS) : 0;
        try {
            const res = await fetch(url, abort ? { signal: abort.signal } : undefined);
            return res.ok ? await sha256(await res.blob()) : null;
        }
        catch {
            return null;
        }
        finally {
            clearTimeout(timer);
        }
    })();
    job.then((hex) => { if (hex == null && byUrl.get(url) === job)
        byUrl.delete(url); });
    byUrl.set(url, job);
    return job;
}
function hashOfCandidate(c) {
    const f = c.file;
    if (typeof f.sha256 === 'string' && f.sha256)
        return Promise.resolve(f.sha256.toLowerCase());
    const local = f.source || f.raw;
    if (typeof Blob !== 'undefined' && local instanceof Blob)
        return hashOfFile(local);
    if (f.size > MAX_REMOTE_HASH_MB * 1024 * 1024)
        return Promise.resolve(null);
    return hashOfUrl(f.dataUrl);
}
export async function findDuplicate(file, candidates, { onProgress } = {}) {
    if (!file || !canHash())
        return null;
    const sameSize = (candidates || []).filter((c) => c && c.file && c.file.size === file.size
        && (c.file.dataUrl || c.file.source || c.file.raw || c.file.sha256));
    if (!sameSize.length)
        return null;
    const total = sameSize.length;
    const report = (done) => { if (onProgress)
        onProgress({ done, total }); };
    report(0);
    await yieldToUi();
    const mine = await hashOfFile(file);
    if (!mine)
        return null;
    for (let i = 0; i < total; i++) {
        const c = sameSize[i];
        const theirs = await hashOfCandidate(c);
        report(i + 1);
        if (theirs === mine)
            return c;
        await yieldToUi();
    }
    return null;
}
export async function findDuplicateAmongFiles(file, files) {
    if (!file || !canHash())
        return null;
    const sameSize = (files || []).filter((f) => f && f.size === file.size);
    if (!sameSize.length)
        return null;
    const mine = await hashOfFile(file);
    if (!mine)
        return null;
    for (const f of sameSize) {
        if (await hashOfFile(f.raw || f) === mine)
            return f;
        await yieldToUi();
    }
    return null;
}
