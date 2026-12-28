import { t as translate } from '../localization/index.js';
import { registerDictionaryLabels, registerDictionaryOptions } from './dictionaryLabels.js';
import { loadBatch } from './dictionaries.js';
import { onMetadataInvalidated } from './metadata.js';
import { registerFloorCategories } from './photoFloors.js';
import * as residentialHouse from '../modules/residential-house/data/dictionaries.js';
import * as apartment from '../modules/apartment/data/dictionaries.js';
import * as civil from '../modules/civil/data/dictionaries.js';
import * as landPlot from '../modules/land-plot/data/dictionaries.js';
const MODULES = [
    { id: 'residential-house', mod: residentialHouse, kind: 'ResidentialHouse' },
    { id: 'apartment', mod: apartment, kind: 'Apartment' },
    { id: 'civil', mod: civil, kind: 'Civil' },
    { id: 'land-plot', mod: landPlot, kind: 'LandPlot' },
];
const NAMES = {
    StatusOc: 'STATUS_OC',
    StatusBuild: 'STATUS_BUILD',
    BuildType: 'BUILD_TYPE',
    Heating: 'HEATING',
    PhotoCat: 'PHOTO_CAT',
    DocTypes: 'DOC_TYPES',
    Catclass: 'CATCLASS',
    ResBuildCat: 'RES_BUILD_CAT',
    ApartmentSeries: 'APARTMENT_SERIES',
    ApartmentLocations: 'APARTMENT_LOCATIONS',
    StructureKind: 'STRUCTURE_KIND',
    MansardType: 'MANSARD_TYPE',
    Rights: ['RIGHTS', 'APARTMENT_RIGHTS'],
    LandForm: ['LAND_FORM', 'LAND_SHAPE'],
    LandRelief: 'LAND_RELIEF',
    WearLevel: 'WEAR_LEVEL',
    TempMode: 'TEMP_MODE',
    StructStrength: 'STRUCT_STRENGTH',
    Engineering: 'ENGINEERING',
    LandTypes: 'LAND_TYPES',
    LandUseCategories: 'LAND_USE_CATEGORIES',
    IrrigationType: 'IRRIGATION_TYPE',
    IrrigationAccess: 'IRRIGATION_ACCESS',
    LandLocation: 'LAND_LOCATION',
    LandRoadLocation: 'LAND_ROAD_LOCATION',
    LandCorner: 'LAND_CORNER',
    LandEncumbrance: 'LAND_ENCUMBRANCE',
    LandBuildings: 'LAND_BUILDINGS',
    LandPurpose: 'LAND_PURPOSE_DOC',
    LandSoil: 'LAND_SOIL',
    LandStoniness: 'LAND_STONINESS',
    LandCategories: 'LAND_CATEGORIES',
    LandImprovementRank: 'IMPROVEMENT_RANKS',
    LandAuxCondition: 'AUX_CONDITION',
    LandAuxClass: 'AUX_CLASS',
    LandUtilityStatus: 'LAND_UTILITY_STATUS',
    LandElectricity: 'LAND_ELECTRICITY_STATUS',
    LandCentralWater: 'LAND_WATER_STATUS',
    LandSewerage: 'LAND_SEWERAGE_STATUS',
    LandGasification: 'LAND_GAS_STATUS',
    LandCentralHeating: 'LAND_HEATING_STATUS',
    RailwayAccess: 'RAILWAY_ACCESS',
    LandLeased: 'LAND_LEASED',
    LandLeaseUnit: 'LAND_LEASE_UNITS',
    LandAuxValuation: 'AUX_VALUATION',
    LandPlanDocTypes: 'LAND_PLAN_DOC_TYPES',
    StructFoundation: 'STRUCT.foundation',
    StructWalls: 'STRUCT.wallsExt',
    StructWallsInt: 'STRUCT.wallsInt',
    StructCeilings: 'STRUCT.ceilings',
    StructRoof: 'STRUCT.roof',
    StructFloors: 'STRUCT.floors',
    StructWindows: 'STRUCT.windows',
    StructDoors: 'STRUCT.doors',
    StructFinish: 'STRUCT.finish',
    StructInsulation: 'STRUCT.insulation',
    StructPlinth: 'STRUCT.plinth',
    BuildingAnnexKind: 'ANNEX_KINDS',
    ConditionInner: ['COND_INNER', 'CONDITION_INNER'],
    ConditionOuter: ['COND_OUTER', 'CONDITION_OUTER'],
    ConditionTotal: ['COND_TOTAL', 'CONDITION_TOTAL'],
    LandAuxBuildingKind: null,
    BuildingKind: null,
    BuildingPurposeFact: null,
    CapArch: null,
    CapConstr: null,
    CapPlan: null,
    CapFinish: null,
    CapEngineering: null,
    CapFrame: null,
    CapFloors: null,
    CapCrane: null,
    OiCategoryGroups: null,
    OiCategoryClass: null,
    OiCategoryOther: null,
    LandImprovements: null,
};
function plainList(mod, path) {
    const [head, key] = path.split('.');
    const target = key ? (mod[head] || {})[key] : mod[head];
    return Array.isArray(target) ? target : null;
}
const namesOf = (body, code) => ((body && body[code] && body[code].values) || []).map((v) => v.original_name ?? v.name);
function fillCategories(mod, body) {
    const groups = namesOf(body, 'OiCategoryGroups');
    const classes = namesOf(body, 'OiCategoryClass');
    const other = namesOf(body, 'OiCategoryOther')[0];
    if (Array.isArray(mod.OI_CATEGORY_GROUPS)) {
        mod.OI_CATEGORY_GROUPS.splice(0, mod.OI_CATEGORY_GROUPS.length, ...groups.map((label, i) => ({ key: `g${i + 1}`, label, classes: [...classes] })));
    }
    if (mod.OI_CATEGORY_OTHER) {
        mod.OI_CATEGORY_OTHER.key = 'other';
        mod.OI_CATEGORY_OTHER.label = other || '';
    }
}
function fillImprovements(mod, body) {
    const groups = mod.IMPROVEMENT_GROUPS;
    if (!Array.isArray(groups) || !groups.length)
        return;
    const values = namesOf(body, 'LandImprovements');
    const known = new Set(groups.flatMap((g) => g.options));
    groups.forEach((g) => {
        g.options.splice(0, g.options.length, ...values.filter((v) => g.options.includes(v) || false));
    });
    const rest = values.filter((v) => !known.has(v));
    if (rest.length)
        groups[0].options.push(...rest);
}
function fillAuxBuildings(mod, body) {
    const groups = mod.AUX_BUILDING_GROUPS;
    if (!Array.isArray(groups) || !groups.length)
        return;
    const values = namesOf(body, 'LandAuxBuildingKind');
    const known = new Set(groups.flatMap((g) => g.options));
    groups.forEach((g) => {
        g.options.splice(0, g.options.length, ...values.filter((v) => g.options.includes(v)));
    });
    const rest = values.filter((v) => !known.has(v));
    if (rest.length)
        groups[0].options.push(...rest);
}
const BATCH = 40;
function loadAll(codes, kind) {
    const parts = [];
    for (let i = 0; i < codes.length; i += BATCH)
        parts.push(codes.slice(i, i + BATCH));
    return Promise.all(parts.map((part) => loadBatch(part, kind)))
        .then((bodies) => Object.assign({}, ...bodies));
}
let generation = 0;
const states = new Map();
onMetadataInvalidated(() => {
    generation += 1;
    states.clear();
});
function applyDictionaries(mod, body) {
    registerDictionaryLabels(body);
    registerFloorCategories(body && body.PhotoCat && body.PhotoCat.values);
    Object.entries(NAMES).forEach(([code, path]) => {
        if (!path)
            return;
        const values = namesOf(body, code);
        [].concat(path).forEach((one) => {
            const target = plainList(mod, one);
            if (target) {
                target.splice(0, target.length, ...values);
                registerDictionaryOptions(code, target);
            }
        });
    });
    fillCategories(mod, body);
    if (mod !== civil)
        fillCategories(civil, body);
    fillImprovements(mod, body);
    fillAuxBuildings(mod, body);
}
function ensureKind({ mod, kind }) {
    const known = states.get(kind);
    if (known?.done)
        return Promise.resolve();
    if (known?.pending)
        return known.pending;
    const current = generation;
    const state = { done: false, pending: null };
    state.pending = loadAll(Object.keys(NAMES), kind).then((body) => {
        if (current !== generation)
            throw new Error(translate('cards.dictionariesUpdated'));
        if (Object.keys(NAMES).some((code) => !Array.isArray(body?.[code]?.values))) {
            throw new Error(translate('cards.dictionariesIncomplete'));
        }
        applyDictionaries(mod, body);
        state.done = true;
    }).finally(() => { state.pending = null; });
    states.set(kind, state);
    return state.pending;
}
const SHARED_MODULES = {
    'residential-house': ['land-plot'],
    apartment: ['land-plot'],
    civil: ['land-plot', 'apartment'],
    'land-plot': ['apartment'],
};
export function ensureModuleDictionaries(typeId) {
    const required = new Set([typeId, ...(SHARED_MODULES[typeId] || [])]);
    const modules = typeId ? MODULES.filter((entry) => required.has(entry.id)) : MODULES;
    return Promise.all(modules.map(ensureKind));
}
