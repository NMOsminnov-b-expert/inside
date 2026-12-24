import { t } from '../localization/index.js';
export const LAND_PHOTO_CAT = 'Земельный участок';
export function photoOwner(rec, oi, cat) {
    if (cat !== LAND_PHOTO_CAT || oi?.landId == null)
        return oi;
    return rec?.oi?.find((o) => o.card === 'land' && String(o.id) === String(oi.landId)) || oi;
}
export function sharedLandPhoto(rec, oi, cat) {
    return cat === LAND_PHOTO_CAT && oi?.card === 'land'
        && rec?.oi?.some((o) => o.landId != null && String(o.landId) === String(oi.id));
}
export function photoDeleteText(rec, oi, cat, text) {
    return sharedLandPhoto(rec, oi, cat) ? `${text} ${t('cards.landPhotoDelete')}` : text;
}
export function viewerLand(ctx) {
    const shared = ctx.oi?.landPhotos;
    if (!shared)
        return null;
    const own = Object.values(ctx.oi.photos || {}).reduce((sum, n) => sum + n, 0);
    return { ...shared, own, total: own + shared.count };
}
