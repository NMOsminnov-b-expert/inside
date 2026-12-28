import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { apiGet } from './api.js';
import { documentOf } from './cardRecord.js';
export const COD_SCOPE = 'cod';
const byCard = new Map();
const dayOf = (iso) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
};
function codDocumentOf(d) {
    const doc = documentOf(d);
    return {
        ...doc,
        date: doc.date || dayOf(d.created),
        readOnly: true,
        inCard: d.in_card === true,
        node: { id: d.node ? d.node.id : null, key: d.node ? d.node.key : '', name: d.node ? d.node.name : '' },
    };
}
const SHOW_COD_DOCS = false;
export async function loadCodDocs(rec) {
    if (!SHOW_COD_DOCS) {
        if (rec)
            byCard.set(String(rec.id), []);
        return [];
    }
    if (!rec || !/^\d+$/.test(String(rec.id)))
        return [];
    try {
        const res = await apiGet(`/cards/${encodeURIComponent(rec.id)}/cod-documents`);
        byCard.set(String(rec.id), (res.items || []).map(codDocumentOf));
    }
    catch {
        byCard.set(String(rec.id), []);
    }
    return byCard.get(String(rec.id));
}
export function codDocsOf(rec) {
    if (!rec)
        return [];
    const id = String(rec.id);
    if (!byCard.has(id))
        byCard.set(id, []);
    return byCard.get(id);
}
const inCard = (rec, d) => d.inCard || (rec.docs || []).some((x) => String(x.id) === String(d.id));
export function codActionHTML(rec, d) {
    return inCard(rec, d) ? `<span class="cod-in-card">${esc(t('cards.cod.inCard'))}</span>` : '';
}
export function codOpenHTML(node, label = `${t('cards.cod.openInCod')} ↗`) {
    return node && node.key ? `<a class="cod-open" href="#/cod?node=${encodeURIComponent(node.key)}&tab=docs" title="${esc(t('cards.cod.openInCod'))}${node.name ? `: ${esc(node.name)}` : ''}">${esc(label)}</a>` : '';
}
