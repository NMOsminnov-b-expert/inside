import { __css } from '../env.js';
await __css(new URL('./dropzone.css', import.meta.url).href);
const MIME_BY_EXT = {
    pdf: 'application/pdf',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg',
    png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
    tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif',
};
function extOf(name) {
    const m = /\.([^./\\]+)$/.exec(name || '');
    return m ? m[1].toLowerCase() : '';
}
function acceptTokens(accept) {
    const list = Array.isArray(accept) ? accept : String(accept || '').split(',');
    return list.map((s) => String(s).trim().toLowerCase()).filter(Boolean);
}
export function acceptsFile(file, accept) {
    const tokens = acceptTokens(accept);
    if (!tokens.length)
        return true;
    if (!file)
        return false;
    const ext = extOf(file.name);
    const mime = String(file.type || MIME_BY_EXT[ext] || '').toLowerCase();
    return tokens.some((token) => {
        if (token.startsWith('.'))
            return ext !== '' && token === '.' + ext;
        if (token === '*/*' || token === '*')
            return true;
        if (token.endsWith('/*'))
            return mime.startsWith(token.slice(0, -1));
        return mime === token;
    });
}
function carriesFiles(dt) {
    if (!dt || !dt.types)
        return false;
    return Array.from(dt.types).includes('Files');
}
export function filesFromDataTransfer(dt, accept) {
    const accepted = [];
    const rejected = [];
    if (!dt)
        return { accepted, rejected };
    const items = dt.items ? Array.from(dt.items) : [];
    const fromItems = items.filter((it) => it && it.kind === 'file');
    const entries = fromItems.length
        ? fromItems.map((it) => ({
            file: it.getAsFile(),
            dir: typeof it.webkitGetAsEntry === 'function' && !!(it.webkitGetAsEntry() || {}).isDirectory,
        }))
        : Array.from(dt.files || []).map((file) => ({ file, dir: false }));
    for (const { file, dir } of entries) {
        if (!file)
            continue;
        if (!dir && acceptsFile(file, accept))
            accepted.push(file);
        else
            rejected.push(file);
    }
    return { accepted, rejected };
}
function withPath(file, path) {
    if (!file || !path || file.webkitRelativePath)
        return file;
    try {
        Object.defineProperty(file, 'webkitRelativePath', { value: path, configurable: true });
    }
    catch { }
    return file;
}
function readAll(reader) {
    return new Promise((resolve) => {
        const out = [];
        const step = () => reader.readEntries((batch) => {
            if (!batch || !batch.length) {
                resolve(out);
                return;
            }
            out.push(...batch);
            step();
        }, () => resolve(out));
        step();
    });
}
const fileOfEntry = (entry) => new Promise((resolve) => {
    try {
        entry.file(resolve, () => resolve(null));
    }
    catch {
        resolve(null);
    }
});
async function walkDir(dir, prefix, out) {
    for (const child of await readAll(dir.createReader())) {
        if (child.isDirectory)
            await walkDir(child, `${prefix}${child.name}/`, out);
        else if (child.isFile)
            out.push(withPath(await fileOfEntry(child), `${prefix}${child.name}`));
    }
}
export async function filesFromDataTransferDeep(dt, accept) {
    const accepted = [];
    const rejected = [];
    if (!dt)
        return { accepted, rejected };
    const items = dt.items ? Array.from(dt.items) : [];
    const picked = items.filter((it) => it && it.kind === 'file').map((it) => ({
        entry: typeof it.webkitGetAsEntry === 'function' ? it.webkitGetAsEntry() : null,
        file: it.getAsFile(),
    }));
    if (!picked.length)
        return filesFromDataTransfer(dt, accept);
    const files = [];
    for (const { entry, file } of picked) {
        if (entry && entry.isDirectory)
            await walkDir(entry, `${entry.name}/`, files);
        else if (file)
            files.push(file);
    }
    files.forEach((f) => { if (f)
        (acceptsFile(f, accept) ? accepted : rejected).push(f); });
    return { accepted, rejected };
}
let internalDrag = false;
let watching = false;
function watchInternalDrags() {
    if (watching || typeof document === 'undefined')
        return;
    watching = true;
    document.addEventListener('dragstart', () => { internalDrag = true; }, true);
    const done = () => { internalDrag = false; };
    document.addEventListener('dragend', done, true);
    document.addEventListener('drop', () => { setTimeout(done, 0); }, true);
    document.addEventListener('pointermove', done, true);
}
export function bindDropzone(el, { accept, multiple = true, onFiles, activeClass = 'is-over', disabled, folders = false } = {}) {
    if (!el)
        return () => { };
    watchInternalDrags();
    let depth = 0;
    const isOff = () => (typeof disabled === 'function' ? !!disabled() : !!disabled);
    const ours = (e) => !internalDrag && carriesFiles(e.dataTransfer);
    const light = (on) => {
        el.classList.toggle(activeClass, on);
        el.classList.toggle('dz-active', on);
    };
    const reset = () => { depth = 0; light(false); };
    const onEnter = (e) => {
        if (!ours(e))
            return;
        e.preventDefault();
        depth += 1;
        if (!isOff())
            light(true);
    };
    const onOver = (e) => {
        if (!ours(e))
            return;
        e.preventDefault();
        if (e.dataTransfer)
            e.dataTransfer.dropEffect = isOff() ? 'none' : 'copy';
    };
    const onLeave = (e) => {
        if (!ours(e))
            return;
        depth = Math.max(0, depth - 1);
        if (!depth)
            light(false);
    };
    const onDrop = (e) => {
        if (!ours(e))
            return;
        e.preventDefault();
        reset();
        if (isOff())
            return;
        const deliver = ({ accepted, rejected }) => {
            const take = multiple ? accepted : accepted.slice(0, 1);
            if (onFiles && (take.length || rejected.length))
                onFiles(take, rejected);
        };
        if (folders)
            filesFromDataTransferDeep(e.dataTransfer, accept).then(deliver);
        else
            deliver(filesFromDataTransfer(e.dataTransfer, accept));
    };
    el.addEventListener('dragenter', onEnter);
    el.addEventListener('dragover', onOver);
    el.addEventListener('dragleave', onLeave);
    el.addEventListener('drop', onDrop);
    return () => {
        el.removeEventListener('dragenter', onEnter);
        el.removeEventListener('dragover', onOver);
        el.removeEventListener('dragleave', onLeave);
        el.removeEventListener('drop', onDrop);
        reset();
    };
}
