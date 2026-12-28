import { t } from '../../localization/index.js';
import { apiGet, apiPatch } from '../../kernel/api.js';
import { dictValueId } from '../../kernel/fileUpload.js';
import { oiLabel } from '../../kernel/unassignedPhotos.js';
export function photoPatchOps({ cardItemId = null, categoryId = null } = {}) {
    const ops = [];
    if (cardItemId != null)
        ops.push({ op: 'replace', path: '/card_item_id', value: Number(cardItemId) });
    if (categoryId != null)
        ops.push({ op: 'replace', path: '/category_id', value: categoryId });
    return ops;
}
export function sameCard(rows) {
    const ids = new Set((rows || []).map((r) => r && r.cardId));
    if (ids.size !== 1)
        return null;
    const [id] = ids;
    return id || null;
}
export async function cardLetters(cardId, { get = apiGet } = {}) {
    const body = await get(`/cards/${encodeURIComponent(cardId)}/items`);
    const items = Array.isArray(body) ? body : (body && body.items) || [];
    return items.map((i) => ({
        id: String(i.id),
        label: oiLabel({ letter: i.letter || '', name: i.name || '', card: i.letter ? '' : 'land' }),
    }));
}
export async function patchPhotos(rows, where, { patch = (id, ops) => apiPatch(`/documents/${encodeURIComponent(id)}`, ops), resolveCategory = (name, kind) => dictValueId('PhotoCat', name, kind), } = {}) {
    const done = [];
    const failed = [];
    for (const row of rows) {
        try {
            let categoryId = null;
            if (where.category) {
                categoryId = await resolveCategory(where.category, row.typeCode || undefined);
                if (categoryId == null)
                    throw new Error(t('photos.group.noCategory', { cat: where.category }));
            }
            const ops = photoPatchOps({ cardItemId: where.cardItemId, categoryId });
            if (ops.length)
                await patch(row.id, ops);
            done.push(row.id);
        }
        catch (error) {
            failed.push({ id: row.id, error });
        }
    }
    return { done, failed };
}
