import { getLocale, t as translate } from '../localization/index.js';
export const KIND_IDS = { Civil: 13000, ResidentialHouse: 13001, Apartment: 13002, LandPlot: 13003, Mechanisms: 13005, Vehicles: 13006 };
export const OC_KINDS = [
    {
        id: 'residential-house',
        code: 'ResidentialHouse',
        label: translate('cards.residential'),
        plural: translate('cards.residentials'),
        icon: '▣',
        accent: 'blue',
        order: 10,
        hint: translate('cards.houseKindHint'),
    },
    {
        id: 'apartment',
        code: 'Apartment',
        label: translate('cards.apartmentKind'),
        plural: translate('cards.apartments'),
        icon: '▤',
        accent: 'blue',
        order: 20,
        hint: translate('cards.apartmentKindHint'),
    },
    {
        id: 'civil',
        code: 'Civil',
        label: translate('cards.nonResidential'),
        plural: translate('cards.nonResidentials'),
        icon: '▦',
        accent: 'blue',
        order: 30,
        hint: translate('cards.nonResidentialHint'),
    },
    {
        id: 'land-plot',
        code: 'LandPlot',
        label: translate('cards.land'),
        plural: translate('cards.lands'),
        icon: '◇',
        accent: 'teal',
        order: 50,
        hint: translate('cards.landKindHint'),
    },
    {
        id: 'mechanisms',
        code: 'Mechanisms',
        label: translate('movable.mech.kind'),
        plural: translate('movable.mech.kind'),
        icon: '⚙',
        accent: 'blue',
        order: 70,
        movable: true,
        hint: translate('movable.mech.hint'),
    },
    {
        id: 'vehicle',
        code: 'Vehicles',
        label: translate('movable.ts.kindPlural'),
        plural: translate('movable.ts.kindPlural'),
        icon: '⛟',
        accent: 'teal',
        order: 80,
        movable: true,
        hint: translate('movable.ts.hint'),
    },
];
export function kindById(id) {
    return OC_KINDS.find((k) => k.id === id) || null;
}
export function kindByCode(code) {
    return OC_KINDS.find((k) => k.code === code) || null;
}
export function cardRouteKind(card) {
    const code = card?.type?.code || card?.type_code;
    const id = Number(card?.type?.id);
    if (code === 'Undefined' || (!code && id === 13007))
        return kindByCode('Civil');
    return code ? kindByCode(code) : OC_KINDS.find(k => KIND_IDS[k.code] === id) || null;
}
export function kindLabel(code) {
    const kind = kindByCode(code);
    return kind ? kind.label : String(code || '');
}
export function kindDisplayLabel(id, canonical = '') {
    return getLocale() === 'ru' ? canonical : (kindById(id)?.label ?? canonical);
}
export function supportsCardContacts(type) {
    return type?.code !== 'Mechanisms' && Number(type?.id) !== KIND_IDS.Mechanisms;
}
