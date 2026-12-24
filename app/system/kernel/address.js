const clean = (value) => String(value == null ? '' : value).trim();
const join = (separator, parts) => parts.map(clean).filter(Boolean).join(separator);
const prefixed = (prefix, value) => (clean(value) ? prefix + clean(value) : '');
const PLACE_TYPES = ['г.', 'ш.', 'с.', 'пгт', 'шаары', 'айылы'];
const barePlace = (value) => {
    const text = clean(value);
    const type = PLACE_TYPES.find((i) => text.toLowerCase().endsWith(' ' + i));
    return type ? text.slice(0, -type.length).trim() : text;
};
const samePlace = (city, district) => Boolean(clean(city) && clean(district))
    && barePlace(city).toLowerCase() === barePlace(district).toLowerCase();
export function ocAddressTop(rec) {
    if (!rec)
        return '';
    const district = samePlace(rec.city, rec.district) ? '' : rec.district;
    return join(', ', [rec.city, district, rec.microdistrict]);
}
export function ocAddressBottom(rec) {
    if (!rec)
        return '';
    return join(', ', [prefixed('ул. ', rec.street), prefixed('д. ', rec.house), prefixed('кв. ', rec.flat)]);
}
export function ocFullAddress(rec) {
    return join(', ', [ocAddressTop(rec), ocAddressBottom(rec)]);
}
