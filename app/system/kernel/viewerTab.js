import { docFormatOf } from './docFormats.js';
import { officeState } from './officeState.js';
import { esc } from './dom.js';
import { mediaIcons } from './mediaIcons.js';
import { saveUrl } from './download.js';
import { filesLocked } from './operatorFiles.js';
import { t } from '../localization/index.js';
import { glassMenu } from './glassMenu.js';
import { toast } from './toast.js';
import { ribbonSpot } from './viewerState.js';
function readerButton(file, pages) {
    if (!file?.dataUrl || !pages?.length)
        return '';
    if (!['pdf', 'image', 'docx'].includes(pages[0].kind) && !['xlsx', 'csv'].includes(docFormatOf(file.name, file.mime)))
        return '';
    const label = t('viewer.tool.open');
    return `<button type="button" class="tool-btn" data-view-window aria-haspopup="menu" aria-expanded="false" title="${label}" aria-label="${label}">
    ${mediaIcons.external}</button>`;
}
export function viewTools(file, pages) {
    const button = readerButton(file, pages);
    return button ? `<div class="tool-group">${button}</div>` : '';
}
export function fileActionsHTML(file, allowReader = true) {
    if (!file?.dataUrl)
        return '';
    const label = esc(t('pages.download'));
    const save = filesLocked() ? '' : `<a class="tool-btn" href="${esc(saveUrl(file.dataUrl))}" download="${esc(file.name || '')}" title="${label}" aria-label="${label}">${mediaIcons.download}</a>`;
    return (allowReader ? readerButton(file, file.pages) : '') + save;
}
export function viewSpot(stage, page, attr = 'data-vpageblk') {
    const spot = ribbonSpot(stage, attr);
    return spot?.page === page ? spot : { page, frac: 0, x: spot?.x || 0 };
}
export async function openReader(anchor, file, pages, spot, zoom, rot, { doc, siblings }) {
    if (anchor.getAttribute('aria-expanded') === 'true')
        return;
    anchor.setAttribute('aria-expanded', 'true');
    const target = await glassMenu({ anchor, compact: true, actions: [
            { key: 'tab', label: t('viewer.tool.tab'), icon: 'M4 5h7l2 3h7v12H4z M12 11v6m-3-3h6' },
            { key: 'window', label: t('viewer.tool.window'), icon: 'M3 4h18v16H3z M3 9h18 M6 6.5h1m2 0h1' },
        ] });
    anchor.setAttribute('aria-expanded', 'false');
    if (!anchor.isConnected || !target)
        return;
    const url = location.pathname + '#/reader';
    const child = target === 'window'
        ? window.open(url, '_blank', `popup=yes,resizable=yes,scrollbars=yes,width=${Math.min(1280, screen.availWidth)},height=${Math.min(900, screen.availHeight)}`)
        : window.open(url, '_blank');
    if (!child) {
        toast(t('viewer.windowBlocked'), 'warn');
        return;
    }
    const cleanup = () => {
        window.removeEventListener('message', ready);
        clearTimeout(timer);
    };
    const ready = (event) => {
        if (event.source !== child || event.origin !== location.origin || event.data !== 'estate-reader-ready')
            return;
        cleanup();
        const { kind, dataUrl, name, mime, aspect, pageCount, pageAspects } = file;
        const alternatives = (doc.files || []).filter(f => f.dataUrl && !f.pending && f.dataUrl !== dataUrl)
            .map(({ id, name, mime, kind, dataUrl }) => ({ id, name, mime, kind, dataUrl }));
        const choices = siblings?.filter(d => d !== doc && String(d.id) !== String(doc.id) && /^\d+$/.test(String(d.id)))
            .map(({ id, name, type, number, date }) => ({ id, name, type, number, date }));
        const cardIds = [...new Set([doc.cardId, ...(doc.links || []).map(l => l.cardId)].filter(Boolean))];
        child.postMessage({
            type: 'estate-reader', office: { ...officeState(anchor, dataUrl) }, zoom, rot, spot, alternatives, choices, cardIds, docId: doc.serverId || doc.id,
            file: { id: 'reader', kind, name, mime, dataUrl, aspect, pageCount, pageAspects,
                pages: pages.map(({ kind, src }) => ({ kind, src })) },
        }, location.origin);
    };
    const timer = setTimeout(cleanup, 30000);
    window.addEventListener('message', ready);
}
