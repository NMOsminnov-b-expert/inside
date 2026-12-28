import { inspectorNames } from './cardInspectors.js';
import { apiGet } from './api.js';
import { mlOf } from './mlTransfer.js';
import { ensureModuleDictionaries } from './moduleDictionaries.js';
import { kindByCode } from './ocKinds.js';
import { rememberPoints } from './dataPoints.js';
import { fmt } from './fmt.js';
import { LAND_PHOTO_CAT, photoOwner } from './photoLand.js';
import { floorPhotoKey } from './photoFloors.js';
import { readCardStatus, readItemStatus } from './cardStatus.js';
import { OI_CATEGORY_GROUPS, OI_CATEGORY_OTHER } from '../modules/civil/data/dictionaries.js';
import { IMPROVEMENT_GROUPS } from '../modules/land-plot/data/dictionaries.js';
import { kindByValue, SIGN_CODES, MULTI_SIGNS } from '../modules/civil/oi/building/capClass.js';
import { parseZones } from '../modules/civil/oi/building/zones.js';
export const AREA_BY_MEASURE = {
    AreaTp: 'tp',
    AreaPud: 'pud',
    AreaPravoUd: 'pravoUd',
    AreaFact: 'fact',
    AreaBuild: 'build',
};
export const HEIGHT_BY_MEASURE = {
    HeightExt: 'ext',
    HeightInt: 'int',
};
export const YEAR_MEASURE = 'YearBuilt';
const STRUCT_BY_ELEMENT = {
    StructFoundation: 'foundation',
    StructWalls: 'wallsExt',
    StructWallsInt: 'wallsInt',
    StructCeilings: 'ceilings',
    StructRoof: 'roof',
    StructFloors: 'floors',
    StructWindows: 'windows',
    StructDoors: 'doors',
    StructFinish: 'finish',
    StructInsulation: 'insulation',
    StructPlinth: 'plinth',
};
export const WEAR_BY_ELEMENT = {
    StructFoundation: 'foundation',
    StructWalls: 'wallsExt',
    StructWallsInt: 'wallsInt',
    StructFinish: 'finish',
    StructInsulation: 'insulation',
    StructRoof: 'roof',
    StructPlinth: 'plinth',
    StructFloors: 'floors',
    StructCeilings: 'ceilings',
    StructWindows: 'windows',
    StructDoors: 'doors',
    StructHeatingWear: 'heating',
};
export const ATTR_FIELD = {
    Rights: { key: 'rights', other: 'rightsOther' },
    FloorCount: { key: 'floors' },
    BuildingPurposeFact: { key: 'purposeFact' },
    StructStrength: { key: 'structStrength' },
    LandTypes: { key: 'landType' },
    LandPurpose: { key: 'purpose', other: 'purposeOther' },
    LandForm: { key: 'form', other: 'formOther' },
    LandCorner: { key: 'corner' },
    LandRelief: { key: 'relief' },
    LandSoil: { key: 'soil' },
    LandBonitet: { key: 'bonitet' },
    LandStoniness: { key: 'stoniness' },
    LandUseCategories: { key: 'useCategory' },
    IrrigationAccess: { key: 'irrigation' },
    IrrigationType: { key: 'irrigationType' },
    LandGasification: { key: 'gasification' },
    LandCentralHeating: { key: 'centralHeating' },
    LandAutonomousHeating: { key: 'autonomousHeating' },
    LandCentralWater: { key: 'centralWater' },
    LandEncumbrance: { key: 'encumbrance' },
    LandEncumbranceArea: { key: 'encumbranceArea' },
    LandBuildings: { key: 'buildings' },
    LandBuildingType: { key: 'buildingType' },
    LandBuildingArea: { key: 'buildingArea' },
    LandLocation: { key: 'location' },
    LandRoadLocation: { key: 'roadLocation' },
    LandLocationFeatures: { key: 'locationFeatures' },
    LandCategories: { key: 'landCategory' },
    LandElectricity: { key: 'electricity' },
    LandSewerage: { key: 'sewerage' },
    LandZone: { key: 'zone' },
    LandMicrodistrict: { key: 'microdistrict' },
    LandDistanceToCenter: { key: 'distanceToCenter' },
    LandImprovementRank: { key: 'improvementRank' },
    LandImprovementNote: { key: 'improvementNote' },
    RailwayAccess: { key: 'railway' },
    LandEncumbranceNote: { key: 'encumbranceNote' },
    LandLeased: { key: 'leased' },
    LandLeasePrice: { key: 'leasePrice' },
    LandLeaseUnit: { key: 'leaseUnit' },
    LandLeaseTerm: { key: 'leaseTerm' },
    LandLeaseNote: { key: 'leaseNote' },
    LandAuxValuation: { key: 'auxValuation' },
    AreasNote: { key: 'areasNote' },
    OiStreet: { key: 'street' },
    OiHouse: { key: 'house' },
    OiFlat: { key: 'flat' },
    SerialNumber: { key: 'serial' },
    ConditionInner: { key: 'conditionInner' },
    ConditionOuter: { key: 'conditionOuter' },
    ConditionTotal: { key: 'conditionTotal' },
    BuildingAnnexes: { key: 'annexesRaw' },
    BuildingRentAreas: { key: 'rentAreasRaw' },
    ProdHeight: { key: 'prodHeight' },
    LandAuxBuildings: { key: 'auxBuildingsRaw' },
};
export const APT_FIELD = {
    ApartmentSeries: { key: 'series' },
    ApartmentLocations: { key: 'location', other: 'locationOther' },
    Rights: { key: 'rights', other: 'rightsOther' },
    AptRooms: { key: 'rooms' },
    AptFloor: { key: 'floor' },
    AptStoreys: { key: 'storeys' },
    AptBuildingFloors: { key: 'buildingFloors' },
    ApartmentAnnexes: { key: 'annexesRaw' },
};
function numText(n) {
    if (n == null)
        return '';
    const v = Number(n);
    if (!Number.isFinite(v))
        return '';
    return Number.isInteger(v) ? String(v) : fmt(v);
}
function attrValue(a) {
    switch (a.data_type) {
        case 'multiple': return (a.values || []).map(name).filter(Boolean);
        case 'numeric':
        case 'decimal': return numText(a.number);
        case 'string': return a.text || '';
        default: return name(a.value);
    }
}
function oiCategoryOf(byCode) {
    if (name((byCode.OiCategoryOther || {}).value))
        return OI_CATEGORY_OTHER.key;
    const groupName = name((byCode.OiCategoryGroups || {}).value);
    const className = name((byCode.OiCategoryClass || {}).value);
    if (!groupName)
        return '';
    const group = OI_CATEGORY_GROUPS.find((g) => g.label === groupName);
    if (!group)
        return '';
    const idx = group.classes.indexOf(className);
    return idx < 0 ? '' : `${group.key}-${idx + 1}`;
}
export function oiCategoryParts(key) {
    const out = { OiCategoryGroups: '', OiCategoryClass: '', OiCategoryOther: '' };
    if (!key)
        return out;
    if (key === OI_CATEGORY_OTHER.key) {
        out.OiCategoryOther = OI_CATEGORY_OTHER.label;
        return out;
    }
    const [groupKey, num] = String(key).split('-');
    const group = OI_CATEGORY_GROUPS.find((g) => g.key === groupKey);
    if (!group)
        return out;
    out.OiCategoryGroups = group.label;
    out.OiCategoryClass = group.classes[Number(num) - 1] || '';
    return out;
}
export function improvementNames(improvements) {
    if (!improvements)
        return [];
    return IMPROVEMENT_GROUPS.flatMap((g) => (Array.isArray(improvements[g.key]) ? improvements[g.key] : []));
}
function improvementsOf(list) {
    const out = {};
    IMPROVEMENT_GROUPS.forEach((g) => {
        out[g.key] = list.filter((v) => g.options.includes(v));
    });
    return out;
}
function applyAttributes(rec, item) {
    const byCode = {};
    (item.attributes || []).forEach((a) => {
        if (a.point && a.point.code)
            byCode[a.point.code] = a;
    });
    Object.entries(byCode).forEach(([code, a]) => {
        const field = ATTR_FIELD[code];
        if (!field)
            return;
        rec[field.key] = attrValue(a);
        if (field.other)
            rec[field.other] = a.manual_text || '';
    });
    const apt = rec.apartment || (rec.apartment = {});
    Object.entries(byCode).forEach(([code, a]) => {
        const field = APT_FIELD[code];
        if (!field)
            return;
        apt[field.key] = attrValue(a);
        if (field.other)
            apt[field.other] = a.manual_text || '';
    });
    const category = oiCategoryOf(byCode);
    if (category)
        rec.oiCategory = category;
    if (rec.card === 'building') {
        rec.litKind = kindByValue(name((byCode.BuildingKind || {}).value));
        rec.capSigns = {};
        Object.entries(SIGN_CODES).forEach(([code, key]) => {
            if (!byCode[code])
                return;
            const v = attrValue(byCode[code]);
            rec.capSigns[key] = MULTI_SIGNS.has(key) ? [].concat(v || []) : v;
        });
        rec.zones = parseZones(attrValue(byCode.BuildingZones || { data_type: 'string' }));
        if (rec.purposeFact === undefined)
            rec.purposeFact = '';
    }
    const improvements = byCode.LandImprovements;
    if (improvements)
        rec.improvements = improvementsOf(attrValue(improvements));
    const jsonList = (attr) => {
        try {
            const v = JSON.parse(attrValue(attr) || '[]');
            return Array.isArray(v) ? v : [];
        }
        catch {
            return [];
        }
    };
    if (byCode.OiSpecials) {
        rec.specials = jsonList(byCode.OiSpecials)
            .map((x, i) => ({ id: `s-${i + 1}`, text: x.text || '', date: x.date || '' }));
    }
    if (byCode.ApartmentLayouts) {
        rec.plans = jsonList(byCode.ApartmentLayouts)
            .map((x, i) => ({ id: `pl-${i + 1}`, name: x.name || '', date: x.date || '' }));
    }
}
function floorListOf(item) {
    return (item.floors || [])
        .slice()
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        .map((f) => {
        const row = {
            id: f.id == null ? null : String(f.id),
            name: f.name || '',
            cat: f.category || 'over',
            on: !!f.is_auto,
            area: numText(f.area_tp),
            areaBuild: numText(f.area_build),
            hExt: f.height_ext == null ? '' : String(f.height_ext),
            hInt: f.height_int == null ? '' : String(f.height_int),
        };
        if (row.cat === 'mansard')
            row.mansardType = name(f.mansard_type);
        return row;
    });
}
const REALTY_CARDS = ['apartment', 'building', 'land', 'mech', 'vehicle'];
const OI_CARDS_IN = {
    apartment: new Set([...REALTY_CARDS, 'aux']),
    civil: new Set([...REALTY_CARDS, 'aux']),
    'land-plot': new Set([...REALTY_CARDS, 'aux']),
    'residential-house': new Set([...REALTY_CARDS, 'aux']),
    mechanisms: new Set(['mech']),
    vehicle: new Set(['vehicle']),
};
const CARD_BY_ITEM_KIND = {
    Building: 'building',
    Apartment: 'apartment',
    Land: 'land',
    MovableList: 'mech',
    Movable: 'mech',
    Vehicle: 'vehicle',
    Outbuilding: 'aux',
};
export function oiCardOf(item, typeId) {
    const card = CARD_BY_ITEM_KIND[item.kind && item.kind.code];
    const allowed = OI_CARDS_IN[typeId];
    if (!card)
        return allowed && !allowed.has('building') ? [...allowed][0] : 'building';
    return allowed && !allowed.has(card) ? 'building' : card;
}
export function typeIdOf(code) {
    const kind = kindByCode(code);
    return kind ? kind.id : null;
}
function name(ref) {
    if (!ref)
        return '';
    const label = ref.name || '';
    return ref.deleted && label ? `${label} (удалён)` : label;
}
function partyDocOf(d) {
    const out = { kind: d.kind || '', number: d.number || '', date: d.date || '', note: d.note || '' };
    if (d.document_id == null)
        return out;
    const doc = d.document || {};
    return {
        ...out,
        documentId: String(d.document_id),
        doc: {
            kind: name(doc.kind) || out.kind,
            kindId: refId(doc.kind),
            number: doc.number || out.number,
            date: ruDate(doc.doc_date) || ruDate(out.date),
            fileName: doc.file_name || '',
            mime: doc.content_type || '',
            deleted: !!doc.deleted,
        },
    };
}
function partyDocs(i) {
    if (Array.isArray(i.docs) && i.docs.length)
        return i.docs.map(partyDocOf);
    return i.doc ? [{ kind: '', number: '', date: '', note: i.doc }] : [];
}
function parties(list) {
    return (list || []).map((i) => (typeof i === 'string'
        ? { name: i, doc: '', share: '', docs: [] }
        : { name: i.name || '', doc: i.doc || '', share: i.share || '', docs: partyDocs(i) }));
}
function refId(ref) {
    return ref && ref.id != null ? ref.id : null;
}
function dateOnly(iso) {
    return iso ? String(iso).slice(0, 10) : '';
}
function ruDate(iso) {
    const d = dateOnly(iso);
    if (!d)
        return '';
    const [y, m, day] = d.split('-');
    return `${day}.${m}.${y}`;
}
function measuresOf(item, code) {
    return (item.measures || []).filter((m) => m.measure_type && m.measure_type.code === code);
}
function chosenMeasure(item, code) {
    const list = measuresOf(item, code);
    const one = list.find((m) => m.chosen) || list[0];
    if (!one)
        return '';
    const n = Number(one.value);
    return Number.isFinite(n) ? (Number.isInteger(n) ? String(n) : fmt(n)) : String(one.value);
}
function heightsOf(item) {
    const heights = { ext: '', int: '' };
    Object.entries(HEIGHT_BY_MEASURE).forEach(([code, key]) => {
        heights[key] = chosenMeasure(item, code);
    });
    return heights;
}
function yearOf(item) {
    const list = measuresOf(item, YEAR_MEASURE);
    const chosen = list.filter((m) => m.chosen);
    return (chosen.length ? chosen : list)
        .map((m) => Math.trunc(Number(m.value)))
        .filter((y) => Number.isFinite(y) && y > 0)
        .sort((a, b) => a - b)
        .join(', ');
}
function areasOf(item) {
    const areas = { tp: '', pud: '', fact: '', build: '' };
    Object.entries(AREA_BY_MEASURE).forEach(([code, key]) => {
        areas[key] = chosenMeasure(item, code);
    });
    areas.pravo = areas.pud;
    const chosen = (item.measures || []).find((m) => m.chosen && m.measure_type && AREA_BY_MEASURE[m.measure_type.code]);
    areas.total = chosen ? areas[AREA_BY_MEASURE[chosen.measure_type.code]] : (areas.tp || areas.fact || areas.pud || '');
    return areas;
}
function structOf(item) {
    const struct = {};
    (item.structure || []).forEach((s) => {
        const key = STRUCT_BY_ELEMENT[s.element && s.element.code];
        if (!key)
            return;
        struct[key] = (s.values || []).map(name).filter(Boolean);
    });
    return struct;
}
function structOtherOf(item) {
    const other = {};
    (item.structure || []).forEach((s) => {
        const key = STRUCT_BY_ELEMENT[s.element && s.element.code];
        if (key && s.material_other)
            other[key] = s.material_other;
    });
    return other;
}
function wearOf(item) {
    const wear = {};
    (item.structure || []).forEach((s) => {
        const key = WEAR_BY_ELEMENT[s.element && s.element.code];
        if (key && s.wear_level)
            wear[key] = name(s.wear_level);
    });
    return wear;
}
function featureNames(item, key) {
    return (((item.features || {})[key]) || []).map(name).filter(Boolean);
}
export function documentOf(d) {
    return {
        id: String(d.id),
        type: name(d.kind) || name(d.category) || 'Прочее',
        kindId: refId(d.kind),
        mlFileId: d.ml_file_id ? String(d.ml_file_id) : '',
        number: d.number || '',
        name: d.name || '',
        date: ruDate(d.doc_date),
        archived: !!d.archived,
        file: d.url ? {
            name: d.file_name || d.name || '',
            mime: d.content_type || '',
            kind: (d.content_type || '').startsWith('image/') ? 'image'
                : d.content_type === 'application/pdf' ? 'pdf' : 'other',
            dataUrl: d.url,
            size: d.size || 0,
        } : null,
    };
}
function itemOf(item, typeId, docsByItem) {
    rememberPoints(item);
    const card = oiCardOf(item, typeId);
    const own = docsByItem.get(item.id) || { docs: [], photos: {}, photoFiles: {}, photoCatIds: {}, photoFloorIds: {} };
    const rec = {
        id: String(item.id),
        version: item.version || '',
        card,
        letter: item.letter || '',
        name: item.name || '',
        status: name(item.status),
        origin: item.origin || 'manual',
        certifiedAt: item.certified_at || null,
        residential: !!item.is_residential,
        eni: item.eni || '',
        year: yearOf(item),
        floors: '',
        heights: heightsOf(item),
        flags: {},
        areas: areasOf(item),
        gps: item.gps ? { lat: item.gps.lat, lon: item.gps.lon } : null,
        buildType: name(item.build_type),
        resCat: name(item.res_cat),
        catClass: name(item.cat_class),
        mansardType: name(item.mansard_type),
        mansardTypeOther: item.mansard_type_other || '',
        struct: structOf(item),
        structOther: structOtherOf(item),
        wear: wearOf(item),
        heating: featureNames(item, 'heating'),
        heatingOther: item.heating_other || '',
        utilities: featureNames(item, 'engineering'),
        tempMode: featureNames(item, 'temp_mode'),
        disComment: item.discrepancy_comment || '',
        dis: !!item.is_discrepancy,
        docs: own.docs,
        photos: own.photos,
        photoFiles: own.photoFiles,
        photoCatIds: own.photoCatIds,
        photoFloorIds: own.photoFloorIds,
        notes: [],
        floorList: floorListOf(item),
        landId: item.land_item_id == null ? null : String(item.land_item_id),
        balanceCost: item.balance_cost == null ? '' : String(item.balance_cost),
        balanceCurrency: item.balance_currency || 'som',
        balanceRate: item.balance_rate == null ? '' : String(item.balance_rate),
        balanceDate: item.balance_date || '',
        balanceSource: item.balance_source || '',
    };
    applyAttributes(rec, item);
    Object.assign(rec, readItemStatus(item));
    Object.defineProperty(rec, 'src', { value: item, writable: true });
    return rec;
}
export { LAND_PHOTO_CAT };
export function landPhotosOf(record, oi) {
    if (!oi || oi.landId == null)
        return null;
    const land = photoOwner(record, oi, LAND_PHOTO_CAT);
    if (land === oi)
        return null;
    const count = Number(land.photos?.[LAND_PHOTO_CAT]) || 0;
    return count ? { land, count } : null;
}
function bindLandPhotos(record, oi) {
    Object.defineProperty(oi, 'landPhotos', { get: () => landPhotosOf(record, oi), configurable: true });
}
function rootItems(items) {
    const ids = new Set((items || []).map((i) => i.id));
    return (items || []).filter((i) => i.parent_item_id == null || !ids.has(i.parent_item_id));
}
function childTree(items, parentId, docsByItem, depth = 0) {
    if (depth > 4)
        return [];
    return (items || []).filter((i) => i.parent_item_id === parentId).map((i) => {
        rememberPoints(i);
        const own = docsByItem.get(i.id);
        const photos = own ? Object.values(own.photoFiles).flat().filter(Boolean) : [];
        return { ...i, files: { photos }, children: childTree(items, i.id, docsByItem, depth + 1) };
    });
}
function bindChildren(oi, items, docsByItem) {
    const children = oi.src ? childTree(items, oi.src.id, docsByItem) : [];
    Object.defineProperty(oi, 'children', { value: children, writable: true, configurable: true });
}
const SAVED_KEYS = [
    'purposeTP', 'eni', 'institutionId', 'subordinationId',
    'regionId', 'districtId', 'cityId', 'complex',
    'microdistrict', 'street', 'house', 'flat', 'inspectionDue',
    'balanceCost', 'balanceRate', 'balanceCurrency', 'balanceDate', 'balanceSource', 'balanceByItems',
];
export function savedOf(rec) {
    const snap = {};
    SAVED_KEYS.forEach((key) => { snap[key] = rec[key]; });
    snap.gps = rec.gps ? { lat: rec.gps.lat, lon: rec.gps.lon } : null;
    snap.respIds = { ...(rec.respIds || {}) };
    snap.owners = (rec.owners || []).map((i) => (i.docs ? { ...i, docs: i.docs.map((d) => ({ ...d })) } : { ...i }));
    snap.users = (rec.users || []).map((i) => (i.docs ? { ...i, docs: i.docs.map((d) => ({ ...d })) } : { ...i }));
    return snap;
}
export function toRecord(card, typeId) {
    const docsByItem = new Map();
    const ocDocs = [];
    (card.documents || []).forEach((d) => {
        const itemId = d.card_item_id;
        if (itemId == null) {
            if (!d.is_photo)
                ocDocs.push(documentOf(d));
            return;
        }
        if (!docsByItem.has(itemId))
            docsByItem.set(itemId, { docs: [], photos: {}, photoFiles: {}, photoCatIds: {}, photoFloorIds: {} });
        const bucket = docsByItem.get(itemId);
        if (!d.is_photo) {
            bucket.docs.push(documentOf(d));
            return;
        }
        const base = name(d.category) || 'Прочее';
        const cat = d.floor && d.floor.id != null ? floorPhotoKey(base, d.floor.name || '') : base;
        bucket.photos[cat] = (bucket.photos[cat] || 0) + 1;
        if (cat !== base)
            bucket.photoFloorIds[cat] = String(d.floor.id);
        else if (d.category && d.category.id != null)
            bucket.photoCatIds[cat] = d.category.id;
        bucket.photoFiles[cat] = bucket.photoFiles[cat] || [];
        const file = documentOf(d).file;
        bucket.photoFiles[cat].push(file ? { ...file, docId: String(d.id) } : null);
    });
    const record = {
        id: String(card.id),
        canEdit: card.can_edit === true,
        canWriteNotes: card.can_write_notes === true,
        canAttach: card.can_attach === true,
        typeId,
        title: card.title || '',
        totalArea: card.metrics?.area ?? null,
        movable: card.movable === true,
        category: name(card.category),
        type: name(card.type),
        purposeTP: card.purpose_tp || '',
        eni: card.eni || '',
        balanceCost: card.balance_cost == null ? '' : String(card.balance_cost),
        balanceCurrency: card.balance_currency || 'som',
        balanceRate: card.balance_rate == null ? '' : String(card.balance_rate),
        balanceDate: card.balance_date || '',
        balanceSource: card.balance_source || '',
        balanceByItems: card.balance_by_items === true,
        mlUrl: card.ml_url || '',
        ml: mlOf(card.ml),
        typeCode: (card.type && card.type.code) || '',
        address: card.address || '',
        microdistrict: card.microdistrict || '',
        street: card.street || '',
        house: card.house || '',
        flat: card.flat || '',
        addressSource: name(card.address_source),
        region: name(card.region),
        regionId: card.region ? card.region.id : null,
        district: name(card.district),
        districtId: card.district ? card.district.id : null,
        city: name(card.city),
        cityId: card.city ? card.city.id : null,
        gps: card.gps ? { lat: card.gps.lat, lon: card.gps.lon } : null,
        status: name(card.status),
        statusId: card.status ? card.status.id : null,
        statusBasis: card.status_basis || '',
        returnReason: card.return_reason || '',
        version: card.version || '',
        transitions: (card.transitions || []).map((t) => ({
            id: t.to ? t.to.id : null,
            name: name(t.to),
            reasonRequired: !!t.reason_required,
            isReturn: !!t.is_return,
            roleAllowed: t.role_allowed !== false,
            allowed: !!t.allowed,
            blockers: t.blockers || [],
            itemsRequired: !!t.items_required,
        })).filter((t) => t.id != null),
        ...readCardStatus(card),
        institution: name(card.institution),
        institutionId: card.institution ? card.institution.id : null,
        subordination: name(card.subordination),
        subordinationId: card.subordination ? card.subordination.id : null,
        complex: !!card.is_complex,
        updatedAt: dateOnly(card.updated),
        owners: parties(card.owners),
        users: parties(card.users),
        resp: {
            gov: name(card.responsible && card.responsible.gov),
            cod: name(card.responsible && card.responsible.cod),
            op: name(card.responsible && card.responsible.op),
            appr: name(card.responsible && card.responsible.appr),
            insp: inspectorNames(card),
        },
        respIds: {
            gov: refId(card.responsible && card.responsible.gov),
            cod: refId(card.responsible && card.responsible.cod),
            op: refId(card.responsible && card.responsible.op),
            appr: refId(card.responsible && card.responsible.appr),
            insp: refId(card.responsible && card.responsible.insp),
        },
        notes: [],
        docs: ocDocs,
        oi: rootItems(card.items).map((item) => itemOf(item, typeId, docsByItem)),
    };
    record.oi.forEach((oi) => {
        bindLandPhotos(record, oi);
        bindChildren(oi, card.items, docsByItem);
    });
    record.saved = savedOf(record);
    return record;
}
export async function fetchRecord(id, typeId, pending = null) {
    const [card] = await Promise.all([
        pending || apiGet(`/cards/${encodeURIComponent(id)}`),
        ensureModuleDictionaries(typeId),
    ]);
    return toRecord(card, typeId);
}
