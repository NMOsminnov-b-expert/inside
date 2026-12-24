import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { paintOfficeViews } from './officeView.js';
const WORKER = new URL('../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
const MAX_SCALE = 9;
let libPromise = null;
function loadLib() {
    if (!libPromise) {
        libPromise = import('../vendor/pdfjs/pdf.min.js').then((lib) => {
            lib.GlobalWorkerOptions.workerSrc = WORKER;
            return lib;
        });
    }
    return libPromise;
}
const DOC_CACHE_LIMIT = 6;
const docCache = new Map();
export function pdfKeyOf(url) {
    const s = String(url || '');
    const q = s.indexOf('?');
    return q < 0 ? s : s.slice(0, q);
}
function touch(key) {
    const v = docCache.get(key);
    docCache.delete(key);
    docCache.set(key, v);
}
export function releasePdf(url) {
    const key = pdfKeyOf(url);
    const entry = docCache.get(key);
    if (!entry)
        return;
    docCache.delete(key);
    Promise.resolve(entry).then((doc) => doc && doc.destroy && doc.destroy()).catch(() => { });
}
const progress = new Map();
let progressFrame = 0;
const MB = 1024 * 1024;
const mb = (n) => (n / MB).toFixed(n >= 10 * MB ? 0 : 1).replace('.', ',');
export function pdfProgressOf(url) {
    const p = progress.get(pdfKeyOf(url));
    if (!p)
        return null;
    const share = p.total ? Math.min(1, p.loaded / p.total) : null;
    const text = p.total
        ? translate('cards.pdfLoadingOf', { value1: mb(p.loaded), value2: mb(p.total) })
        : p.loaded ? translate('cards.pdfLoadingSoFar', { value1: mb(p.loaded) }) : translate('cards.pdfLoading');
    return { share, text };
}
export function pdfProgressHTML(url) {
    const now = pdfProgressOf(url);
    const known = now && now.share != null;
    return `<div class="vpdf-prog ${known ? 'known' : ''}" data-pdf-progress="${esc(pdfKeyOf(url))}" role="status" aria-live="polite">
    <span class="vpdf-prog-bar"><i style="width:${known ? Math.round(now.share * 100) : 0}%"></i></span>
    <span class="vpdf-prog-txt" data-pdf-progress-text>${esc(now ? now.text : translate('cards.pdfLoading'))}</span>
  </div>`;
}
function paintProgress() {
    progressFrame = 0;
    if (typeof document === 'undefined')
        return;
    document.querySelectorAll('[data-pdf-progress]').forEach((el) => {
        const now = pdfProgressOf(el.dataset.pdfProgress);
        if (!now) {
            el.classList.remove('known');
            const wait = el.querySelector('[data-pdf-progress-text]');
            if (wait)
                wait.textContent = translate('cards.pdfLoading');
            return;
        }
        el.classList.toggle('known', now.share != null);
        const bar = el.querySelector('i');
        if (bar && now.share != null)
            bar.style.width = `${Math.round(now.share * 100)}%`;
        const txt = el.querySelector('[data-pdf-progress-text]');
        if (txt)
            txt.textContent = now.text;
    });
}
function publishProgress(key, loaded, total) {
    if (loaded == null)
        progress.delete(key);
    else
        progress.set(key, { loaded, total: total || 0 });
    if (progressFrame || typeof requestAnimationFrame === 'undefined')
        return;
    progressFrame = requestAnimationFrame(paintProgress);
}
function loadDoc(url) {
    const key = pdfKeyOf(url);
    if (docCache.has(key)) {
        touch(key);
        return docCache.get(key);
    }
    docCache.set(key, loadLib().then((lib) => {
        const task = lib.getDocument({ url, disableAutoFetch: true, disableStream: true, rangeChunkSize: 1 << 18 });
        let open = false;
        task.onProgress = ({ loaded, total }) => { if (!open)
            publishProgress(key, loaded, total); };
        return task.promise.finally(() => { open = true; publishProgress(key, null); });
    }));
    while (docCache.size > DOC_CACHE_LIMIT) {
        releasePdf(docCache.keys().next().value);
    }
    return docCache.get(key);
}
export async function getPdfPageCount(url) {
    try {
        const doc = await loadDoc(url);
        return doc.numPages;
    }
    catch (e) {
        console.warn(translate('cards.pdfPageCountError'), e);
        return 1;
    }
}
export async function getPdfPageAspects(url) {
    try {
        const doc = await loadDoc(url);
        const nums = Array.from({ length: doc.numPages }, (_, i) => i + 1);
        const vps = await Promise.all(nums.map((n) => doc.getPage(n).then((p) => p.getViewport({ scale: 1 }))));
        return vps.map((vp) => vp.height / vp.width);
    }
    catch (e) {
        console.warn(translate('cards.pdfDimensionsError'), e);
        return [];
    }
}
async function firstAspect(url) {
    try {
        const vp = (await (await loadDoc(url)).getPage(1)).getViewport({ scale: 1 });
        return [vp.height / vp.width];
    }
    catch (e) {
        console.warn(translate('cards.pdfDimensionsError'), e);
        return [];
    }
}
function noteAspect(url, page, ratio) {
    const known = knownMeta.get(fileKey(url));
    if (known)
        known.pageAspects[page - 1] = ratio;
}
const knownMeta = new Map();
const fileKey = (url) => String(url || '').split('?')[0];
export function applyKnownPdfMeta(file) {
    if (!file || file.kind !== 'pdf' || !file.dataUrl || file.pageCount)
        return;
    const known = knownMeta.get(fileKey(file.dataUrl));
    if (known)
        Object.assign(file, known);
}
export async function resolvePdfMeta(file) {
    if (!file || file.kind !== 'pdf' || !file.dataUrl)
        return false;
    if (file.pageCount || file.metaPending)
        return false;
    file.metaPending = true;
    const pageCount = await getPdfPageCount(file.dataUrl);
    const pageAspects = await firstAspect(file.dataUrl);
    file.metaPending = false;
    file.pageCount = pageCount;
    file.pageAspects = pageAspects;
    file.aspect = pageAspects[0] || null;
    if (pageCount)
        knownMeta.set(fileKey(file.dataUrl), { pageCount, pageAspects, aspect: file.aspect });
    return true;
}
const painted = new WeakMap();
const rendering = new WeakMap();
const latest = new WeakMap();
const MAX_PIXELS = 16_000_000;
const PHONE_PIXELS = 6_000_000;
const phoneScreen = () => typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;
export function capScale(scale, width, height, maxPixels = MAX_PIXELS) {
    const area = width * height * scale * scale;
    return area > maxPixels ? Math.sqrt(maxPixels / (width * height)) : scale;
}
function renderScaleFor(canvas, viewportAt1) {
    const cssWidth = canvas.clientWidth || canvas.parentElement.clientWidth || 430;
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    return Math.min(MAX_SCALE, (cssWidth / viewportAt1.width) * dpr);
}
function zoomBucket(zoom) {
    return Math.round((zoom || 100) / 10) * 10;
}
export function paintKey({ url, page, zoom, width, thumb, far }) {
    const how = thumb ? 'thumb' : `${zoomBucket(zoom)}|${Math.round((width || 0) / 20) * 20}${far ? '|far' : ''}`;
    return `${pdfKeyOf(url)}|${page}|${how}`;
}
const FAR_PIXELS = 1_500_000;
const SLOTS = 3;
let busySlots = 0;
const waiting = [];
function takeSlot() {
    if (busySlots < SLOTS) {
        busySlots++;
        return Promise.resolve();
    }
    return new Promise((r) => waiting.push(r));
}
function freeSlot() {
    const next = waiting.shift();
    if (next)
        next();
    else
        busySlots--;
}
const cancelled = (e) => e && e.name === 'RenderingCancelledException';
export async function paintOne(canvas, zoom, thumbWidth, load = loadDoc, far = false) {
    const url = canvas.dataset.pdfUrl;
    const srcPage = +canvas.dataset.pdfSrc;
    if (!url || !srcPage)
        return;
    const turn = (latest.get(canvas) || 0) + 1;
    latest.set(canvas, turn);
    const stale = () => latest.get(canvas) !== turn || !canvas.isConnected;
    const doc = await load(url);
    const page = await doc.getPage(Math.min(srcPage, doc.numPages));
    if (stale())
        return;
    const base = page.getViewport({ scale: 1 });
    noteAspect(url, srcPage, base.height / base.width);
    const low = !thumbWidth && far;
    const scale = capScale(thumbWidth
        ? (thumbWidth * Math.min(globalThis.devicePixelRatio || 1, 2)) / base.width
        : renderScaleFor(canvas, base), base.width, base.height, low ? FAR_PIXELS : phoneScreen() ? PHONE_PIXELS : MAX_PIXELS);
    const key = paintKey({ url, page: srcPage, zoom, width: canvas.clientWidth, thumb: thumbWidth, far: low });
    if (painted.get(canvas) === key && !rendering.has(canvas))
        return;
    const running = rendering.get(canvas);
    if (running) {
        running.cancel();
        try {
            await running.promise;
        }
        catch { }
        if (stale())
            return;
        if (painted.get(canvas) === key)
            return;
    }
    await takeSlot();
    let done = false;
    try {
        if (stale())
            return;
        done = await renderInto(canvas, page, base, scale, stale);
    }
    finally {
        freeSlot();
    }
    if (!done)
        return;
    painted.set(canvas, key);
    canvas.dataset.painted = key;
}
async function renderInto(canvas, page, base, scale, stale) {
    for (let s = scale, tries = 0;; s /= 2, tries++) {
        const viewport = page.getViewport({ scale: s });
        const width = Math.round(viewport.width);
        const height = Math.round(viewport.height);
        canvas.style.aspectRatio = `${base.width} / ${base.height}`;
        const shown = canvas.classList.contains('ready') && canvas.width > 0;
        let target = canvas;
        let context = null;
        if (shown && typeof document !== 'undefined') {
            const buf = document.createElement('canvas');
            buf.width = width;
            buf.height = height;
            context = buf.getContext('2d');
            if (context)
                target = buf;
        }
        if (target === canvas) {
            painted.delete(canvas);
            delete canvas.dataset.painted;
            canvas.width = width;
            canvas.height = height;
            context = canvas.getContext('2d');
        }
        const last = tries >= 3 || s * base.width < 200;
        if (!context) {
            if (last)
                throw new Error('canvas context unavailable');
            continue;
        }
        const task = page.render({ canvasContext: context, viewport });
        rendering.set(canvas, task);
        try {
            await task.promise;
        }
        catch (e) {
            if (cancelled(e) || stale())
                return false;
            if (last)
                throw e;
            continue;
        }
        finally {
            if (rendering.get(canvas) === task)
                rendering.delete(canvas);
        }
        if (target !== canvas) {
            if (stale())
                return false;
            painted.delete(canvas);
            delete canvas.dataset.painted;
            canvas.width = width;
            canvas.height = height;
            const visible = canvas.getContext('2d');
            if (visible)
                visible.drawImage(target, 0, 0);
            target.width = 0;
        }
        canvas.classList.add('ready');
        canvas.classList.remove('failed');
        return true;
    }
}
export function paintPdfCanvases(root, zoom) {
    if (!root)
        return;
    paintOfficeViews(root, zoom);
    const jobs = [...root.querySelectorAll('canvas[data-pdf-src]')].map((canvas) => {
        const thumbWidth = canvas.dataset.pdfThumb ? +canvas.dataset.pdfThumb : 0;
        const far = !thumbWidth && isFar(canvas);
        return { canvas, thumbWidth, far, rank: thumbWidth ? 1 : far ? 2 : 0 };
    });
    jobs.sort((a, b) => a.rank - b.rank);
    jobs.forEach(({ canvas, thumbWidth, far }) => {
        const hidden = far || (thumbWidth && outOfList(canvas));
        if (hidden && !canvas.classList.contains('ready') && paintWhenNear(canvas, zoom, thumbWidth))
            return;
        paintSafe(canvas, zoom, thumbWidth, far);
    });
}
function paintSafe(canvas, zoom, thumbWidth, far) {
    paintOne(canvas, zoom, thumbWidth, loadDoc, far).catch((e) => {
        console.warn(translate('cards.pdfRenderError'), e);
        canvas.classList.add('failed');
        canvas.dispatchEvent(new CustomEvent('pdfpagefail', { bubbles: true }));
    });
}
const SCROLLERS = '[data-vstage], [data-cmp-stage], .vrail-list';
const observers = new WeakMap();
const awaited = new WeakMap();
function paintWhenNear(canvas, zoom, thumbWidth) {
    const root = canvas.closest(SCROLLERS);
    if (!root || typeof IntersectionObserver === 'undefined')
        return false;
    let watch = observers.get(root);
    if (!watch) {
        watch = new IntersectionObserver((entries) => entries.forEach(({ isIntersecting, target }) => {
            if (!isIntersecting)
                return;
            watch.unobserve(target);
            const job = awaited.get(target);
            if (job?.canvas.isConnected)
                paintSafe(job.canvas, job.zoom, job.thumbWidth, false);
        }), { root, rootMargin: '100% 0px' });
        observers.set(root, watch);
    }
    const box = canvas.parentElement;
    awaited.set(box, { canvas, zoom, thumbWidth });
    watch.unobserve(box);
    watch.observe(box);
    return true;
}
function outOfList(canvas) {
    const list = canvas.closest('.vrail-list');
    if (!list)
        return false;
    const l = list.getBoundingClientRect();
    const c = canvas.parentElement.getBoundingClientRect();
    return c.bottom < l.top || c.top > l.bottom;
}
function isFar(canvas) {
    const stage = canvas.closest('[data-vstage], [data-cmp-stage]');
    if (!stage)
        return false;
    const s = stage.getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    const margin = s.height || 0;
    return c.bottom < s.top - margin || c.top > s.bottom + margin;
}
