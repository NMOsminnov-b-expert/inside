import { t as translate } from '../localization/index.js';
export const LIMITS = {
    cardEni: 64,
    cardAddress: 1024,
    cardStreet: 256,
    cardHouse: 64,
    cardFlat: 64,
    cardPurposeTp: 512,
    cardStatusBasis: 1024,
    cardReturnReason: 1024,
    cardPartyName: 512,
    cardPartyDoc: 512,
    cardPartyShare: 32,
    itemName: 512,
    itemLetter: 64,
    itemEni: 64,
    itemMansardTypeOther: 512,
    itemHeatingOther: 512,
    itemDiscrepancyComment: 1024,
    attributeText: 16384,
    attributeManualText: 512,
    materialOther: 512,
    noteText: 2000,
    dictionaryValueName: 512,
    institutionName: 512,
};
export function maxAttr(key) {
    const n = LIMITS[key];
    return n ? `maxlength="${n}"` : '';
}
export function counterText(value, key) {
    const max = LIMITS[key];
    if (!max)
        return '';
    const left = max - (value || '').length;
    return left > Math.min(200, Math.round(max / 4)) ? '' : translate('cards.remainingCharacters', { value1: left });
}
