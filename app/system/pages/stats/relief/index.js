import { __text } from '../../../env.js';
const markup = await __text(new URL('./view.html', import.meta.url).href);
const styles = await __text(new URL('./view.css', import.meta.url).href);
const day = new URL('./alpine.webp', import.meta.url).href;
const dusk = new URL('./dusk.webp', import.meta.url).href;
const maskUrl = new URL('./mask.png', import.meta.url).href;
const profiles = new URL('./profiles.bin', import.meta.url).href;
const renderer = new URL('../../../vendor/three/three.min.js', import.meta.url).href;
const scenes = new URL('./scenes.js', import.meta.url).href;
const labels = new URL('./labels.js', import.meta.url).href;
const controller = new URL('./controller.js', import.meta.url).href;
export function openRelief(data, fallback) {
    const dialog = document.createElement('dialog');
    const frame = document.createElement('iframe');
    const abort = new AbortController();
    dialog.className = 'st-relief';
    frame.title = 'Интерактивная карта Кыргызстана';
    dialog.setAttribute('aria-label', frame.title);
    frame.allow = 'fullscreen';
    let dispose;
    const closeMap = () => {
        if (abort.signal.aborted)
            return;
        dispose?.();
        abort.abort();
        dialog.close();
        dialog.remove();
    };
    dialog.oncancel = (event) => { event.preventDefault(); closeMap(); };
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const images = markup.replace('{{alpine.webp}}', day).replace('{{dusk.webp}}', dusk);
    const scripts = [renderer, scenes, labels, controller].map((url) => `<script src="${url}"></script>`).join('');
    const loaded = new Promise((resolve) => { frame.onload = resolve; });
    frame.srcdoc = `<!doctype html><html lang="ru" data-theme="${theme}"><head><meta charset="utf-8">
    <style>${styles}</style></head><body>${images}${scripts}</body></html>`;
    dialog.append(frame);
    document.body.append(dialog);
    dialog.showModal();
    const safe = getComputedStyle(dialog);
    loaded.then(() => {
        for (const side of ['top', 'bottom']) {
            frame.contentDocument?.documentElement.style.setProperty(`--safe-${side}`, safe.getPropertyValue(`--safe-${side}`));
        }
    });
    const heights = fetch(profiles, { signal: abort.signal }).then((response) => {
        if (!response.ok)
            throw new Error('Не загружены высоты регионов');
        return response.arrayBuffer();
    });
    Promise.all([loaded, heights]).then(([, buffer]) => {
        if (abort.signal.aborted)
            return;
        dispose = frame.contentWindow.startRelief({ ...data, maskUrl, heights: new Uint8Array(buffer), closeMap });
        frame.focus();
    }).catch((error) => {
        if (abort.signal.aborted)
            return;
        console.error('Не удалось открыть карту с рельефом', error);
        closeMap();
        fallback();
    });
    return closeMap;
}
