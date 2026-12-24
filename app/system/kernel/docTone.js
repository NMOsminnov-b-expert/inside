const BY_ID = { 14002: 'blue', 14000: 'teal', 14016: 'violet', 14001: 'amber', 14010: 'green', 14021: 'slate', 14022: 'rose' };
export function docTone(kindId, typeName = '') {
    if (BY_ID[kindId])
        return BY_ID[kindId];
    const n = String(typeName).toLowerCase();
    if (/гос.?акт|акт на право/.test(n))
        return 'blue';
    if (/техпаспорт|технический паспорт/.test(n))
        return /тс|транспорт|регистрац/.test(n) ? 'violet' : 'teal';
    if (/свидетельств/.test(n))
        return 'violet';
    if (/пуд|правоудостоверя/.test(n))
        return 'amber';
    if (/опис/.test(n))
        return 'green';
    if (/письм/.test(n))
        return 'rose';
    return 'slate';
}
