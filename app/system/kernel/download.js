import { filesLocked } from './operatorFiles.js';
import { t as translate } from '../localization/index.js';
export function saveUrl(url) {
    if (!url)
        return url;
    return url + (url.includes('?') ? '&' : '?') + 'download=1';
}
export async function downloadFile(url, name) {
    if (filesLocked())
        throw new Error(translate('cards.opNoDownload'));
    const res = await fetch(url);
    if (!res.ok)
        throw new Error(`HTTP ${res.status}`);
    const href = URL.createObjectURL(await res.blob());
    try {
        const a = document.createElement('a');
        a.href = href;
        a.download = name || '';
        document.body.appendChild(a);
        a.click();
        a.remove();
    }
    finally {
        setTimeout(() => URL.revokeObjectURL(href), 60_000);
    }
}
