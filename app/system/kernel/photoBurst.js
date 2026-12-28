import { __css } from '../env.js';
import { openModal } from './dialog.js';
import { esc } from './dom.js';
import { t } from '../localization/index.js';
await __css(new URL('./photoBurst.css', import.meta.url).href);
export const SHOT_LIMIT = 250;
export function captureFrame(video) {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    if (!canvas.width || !canvas.height)
        throw new Error(t('cards.loadPhoto'));
    canvas.getContext('2d').drawImage(video, 0, 0);
    return new Promise((resolve, reject) => canvas.toBlob(blob => {
        canvas.width = canvas.height = 0;
        if (!blob)
            return reject(new Error(t('cards.loadPhoto')));
        resolve(new File([blob], 'photo-' + Date.now() + '.jpg', { type: blob.type }));
    }, 'image/jpeg', 0.94));
}
export function openBurst({ label, count, enqueue, fallback, fail }) {
    let stream, closed = false;
    function dismiss(close) {
        if (closed)
            return;
        closed = true;
        stream?.getTracks().forEach(track => track.stop());
        window.removeEventListener('pagehide', stop);
        document.removeEventListener('visibilitychange', onVisibility);
        close();
    }
    let stop;
    function onVisibility() { if (document.hidden)
        stop(); }
    openModal(`<div class="burst-h"><b>${esc(label)}</b><span role="status"></span></div>
    <video playsinline muted autoplay></video>
    <div class="burst-actions">
      <button type="button" class="btn btn-ghost" data-native>${esc(t('cards.phone.systemCamera'))}</button>
      <button type="button" class="burst-shutter" data-frame disabled aria-label="${esc(t('cards.phone.shoot'))}"></button>
      <button type="button" class="btn btn-primary" data-done>${esc(t('cards.phone.endBurst'))}</button>
    </div>`, {
        dismiss, history: true,
        async onMount(back, close) {
            back.classList.add('burst-back');
            const video = back.querySelector('video');
            const frame = back.querySelector('[data-frame]');
            const counter = back.querySelector('[role=status]');
            back.querySelector('.modal').setAttribute('aria-label', label);
            const refresh = () => {
                const n = count();
                counter.textContent = n + ' / ' + SHOT_LIMIT;
                frame.disabled = !video.videoWidth || n >= SHOT_LIMIT;
            };
            stop = () => dismiss(close);
            back.querySelector('[data-done]').onclick = stop;
            back.querySelector('[data-native]').onclick = () => { stop(); fallback(); };
            window.addEventListener('pagehide', stop);
            document.addEventListener('visibilitychange', onVisibility);
            let busy = false;
            video.onplaying = () => { if (!busy)
                refresh(); };
            frame.onclick = async () => {
                if (closed || busy || count() >= SHOT_LIMIT)
                    return;
                busy = frame.disabled = true;
                try {
                    const file = await captureFrame(video);
                    await enqueue(file);
                }
                catch (e) {
                    fail(e);
                }
                finally {
                    busy = false;
                    refresh();
                }
            };
            refresh();
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
                });
                if (closed) {
                    stream.getTracks().forEach(track => track.stop());
                    return;
                }
                video.srcObject = stream;
                await video.play();
            }
            catch {
                if (closed)
                    return;
                stream?.getTracks().forEach(track => track.stop());
                frame.hidden = video.hidden = true;
                counter.textContent = t('cards.phone.systemHint');
            }
        },
    });
    return stop;
}
