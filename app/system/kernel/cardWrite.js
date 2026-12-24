import { t as translate } from '../localization/index.js';
import { apiGet, apiPatch, apiPost, apiPut, apiDelete, ApiError } from './api.js';
import { loadBatch } from './dictionaries.js';
import { onMetadataInvalidated, invalidateMetadata } from './metadata.js';
import { loadNotes, carryNotes } from './notes.js';
import { pointId, pointInfo, ensureDataPoints } from './dataPoints.js';
import { num, numOrNull } from './fmt.js';
import { kindValue, SIGN_CODES, MULTI_SIGNS } from '../modules/civil/oi/building/capClass.js';
import { zonesRaw } from '../modules/civil/oi/building/zones.js';
import { toRecord, AREA_BY_MEASURE, HEIGHT_BY_MEASURE, YEAR_MEASURE, ATTR_FIELD, APT_FIELD, WEAR_BY_ELEMENT, oiCategoryParts, improvementNames, } from './cardRecord.js';
const VERSION_CONFLICTS = ['2446', '2447'];
const CARD_FIELDS = {
    purposeTP: '/purpose_tp',
    eni: '/eni',
    balanceCurrency: '/balance_currency',
    balanceDate: '/balance_date',
    balanceSource: '/balance_source',
};
const CARD_NUM = {
    balanceCost: '/balance_cost',
    balanceRate: '/balance_rate',
};
const CARD_REFS = {
    institutionId: '/institution_id',
    subordinationId: '/subordination_id',
    regionId: '/region_id',
    districtId: '/district_id',
    cityId: '/city_id',
};
const RESP_PATHS = {
    gov: '/resp_gov_user_id',
    cod: '/resp_cod_user_id',
    op: '/resp_operator_user_id',
    appr: '/resp_appraiser_user_id',
};
export const NOT_STORED = {
    resp: {
        short: translate('cards.assignmentsForm'),
        where: translate('cards.responsiblesForm'),
    },
};
function samePartyList(a, b) {
    if (a.length !== b.length)
        return false;
    const docs = (row) => JSON.stringify((row.docs || []).map((d) => (d.documentId
        ? [d.documentId]
        : [d.kind || '', d.number || '', d.date || '', d.note || ''])));
    return a.every((row, i) => row.name === b[i].name
        && (row.share || '') === (b[i].share || '')
        && docs(row) === docs(b[i]));
}
export function cardOps(rec, next) {
    const ops = [];
    const was = rec.saved || rec;
    Object.entries(CARD_FIELDS).forEach(([key, path]) => {
        if (!(key in next))
            return;
        const before = was[key] == null ? '' : String(was[key]);
        const now = next[key] == null ? '' : String(next[key]);
        if (before === now)
            return;
        ops.push(now === '' ? { op: 'remove', path } : { op: 'replace', path, value: now });
    });
    Object.entries(CARD_NUM).forEach(([key, path]) => {
        if (!(key in next))
            return;
        const before = balanceNum(was[key]);
        const now = balanceNum(next[key]);
        if (before === now)
            return;
        ops.push(now == null ? { op: 'remove', path } : { op: 'replace', path, value: now });
    });
    Object.entries(CARD_REFS).forEach(([key, path]) => {
        if (!(key in next))
            return;
        if ((was[key] || null) === (next[key] || null))
            return;
        ops.push(next[key] ? { op: 'replace', path, value: next[key] } : { op: 'remove', path });
    });
    if ('balanceByItems' in next && !!was.balanceByItems !== !!next.balanceByItems) {
        ops.push(next.balanceByItems
            ? { op: 'replace', path: '/balance_by_items', value: true }
            : { op: 'remove', path: '/balance_by_items' });
    }
    if ('gps' in next) {
        const before = was.gps ? `${was.gps.lat},${was.gps.lon}` : '';
        const now = next.gps ? `${next.gps.lat},${next.gps.lon}` : '';
        if (before !== now) {
            ops.push(now === ''
                ? { op: 'remove', path: '/gps' }
                : { op: 'replace', path: '/gps', value: next.gps });
        }
    }
    if ('complex' in next && !!next.complex !== !!was.complex) {
        ops.push({ op: 'replace', path: '/is_complex', value: !!next.complex });
    }
    ['owners', 'users'].forEach((key) => {
        if (!(key in next))
            return;
        if (samePartyList(was[key] || [], next[key] || []))
            return;
        ops.push({
            op: 'replace',
            path: `/${key}`,
            value: next[key].map((row) => ({
                name: row.name,
                share: row.share,
                docs: (row.docs || []).map((d) => (d.documentId
                    ? { document_id: +d.documentId, kind: d.kind || '' }
                    : { kind: d.kind, number: d.number || null, date: d.date || null, note: d.note || null })),
            })),
        });
    });
    if ('respIds' in next) {
        const beforeAll = was.respIds || {};
        Object.entries(RESP_PATHS).forEach(([key, path]) => {
            if (!(key in next.respIds))
                return;
            const before = beforeAll[key] || null;
            const now = next.respIds[key] || null;
            if (before === now)
                return;
            ops.push(now ? { op: 'replace', path, value: now } : { op: 'remove', path });
        });
    }
    return ops;
}
function adopt(rec, card) {
    const fresh = toRecord(card, rec.typeId);
    Object.keys(fresh).forEach((key) => {
        if (key === 'oi' || key === 'notes')
            return;
        rec[key] = fresh[key];
    });
    return rec;
}
const ADDRESS_FIELDS = ['microdistrict', 'street', 'house', 'flat'];
async function saveCardAddress(rec, next) {
    if (!ADDRESS_FIELDS.some((key) => key in next))
        return false;
    const was = rec.saved || rec;
    if (!ADDRESS_FIELDS.some((key) => (was[key] || '') !== (next[key] || '')))
        return false;
    const fill = next.addressSource === 'Cadastre' ? next.cadastre : null;
    const card = await apiPut(`/cards/${encodeURIComponent(rec.id)}/address`, {
        version: rec.version || null,
        microdistrict: next.microdistrict || null,
        street: next.street || null,
        house: next.house || null,
        flat: next.flat || null,
        source: fill ? 'Cadastre' : 'Manual',
        cadastre_eni: fill ? fill.eni : null,
        cadastre_addr: fill ? fill.address : null,
        cadastre_addr_kg: fill ? fill.addressKg : null,
    });
    adopt(rec, card);
    return true;
}
export function cardDirty(rec, next) {
    if (!rec)
        return false;
    if (cardOps(rec, next).length)
        return true;
    const was = rec.saved || rec;
    return ADDRESS_FIELDS.some((key) => key in next && (was[key] || '') !== (next[key] || ''));
}
export function dropCardEdits(rec) {
    if (!rec || !rec.saved)
        return;
    const saved = rec.saved;
    Object.keys(saved).forEach((key) => {
        const value = saved[key];
        rec[key] = Array.isArray(value) ? value.map((i) => ({ ...i }))
            : value && typeof value === 'object' ? { ...value } : value;
    });
    rec.cadastreFill = null;
    rec.cadastreNote = null;
    rec.partiesDraft = null;
}
export async function saveCardFields(rec, next) {
    const ops = cardOps(rec, next);
    let changed = false;
    if (ops.length) {
        const card = await apiPatch(`/cards/${encodeURIComponent(rec.id)}`, [
            { op: 'replace', path: '/version', value: rec.version || '' },
            ...ops,
        ]);
        adopt(rec, card);
        changed = true;
    }
    if (await saveCardAddress(rec, next))
        changed = true;
    return changed;
}
export async function changeStatus(rec, statusId, basis, returnReason, items = null, { whole = false } = {}) {
    const card = await apiPost(`/cards/${encodeURIComponent(rec.id)}/status`, {
        status_id: statusId,
        ...(items ? { items } : {}),
        basis: basis || null,
        return_reason: returnReason || null,
        version: rec.version || null,
    });
    return whole ? applyCard(rec, card) : adopt(rec, card);
}
export function transitionTo(rec, statusName) {
    return (rec.transitions || []).find((t) => t.name === statusName) || null;
}
export async function reloadCard(rec, card = null) {
    applyCard(rec, card || await apiGet(`/cards/${encodeURIComponent(rec.id)}`));
    if (!card)
        await loadNotes(rec);
    return rec;
}
function applyCard(rec, card) {
    const fresh = carryNotes(rec, toRecord(card, rec.typeId));
    Object.keys(fresh).forEach((key) => { rec[key] = fresh[key]; });
    delete rec.needsReload;
    return rec;
}
async function refreshAfterWrite(rec, preserveDrafts = false) {
    try {
        if (preserveDrafts)
            adopt(rec, await apiGet(`/cards/${encodeURIComponent(rec.id)}`));
        else
            await reloadCard(rec);
        delete rec.needsReload;
        return true;
    }
    catch {
        rec.canEdit = false;
        rec.needsReload = true;
        return false;
    }
}
function requireFreshCard(rec) {
    if (rec.needsReload)
        throw new ApiError(0, 'refresh_required', translate('cards.savedReopen'));
}
export async function refreshCardMetadata(rec) {
    try {
        const fresh = toRecord(await apiGet(`/cards/${encodeURIComponent(rec.id)}`), rec.typeId);
        for (const key of ['canEdit', 'transitions', 'status', 'statusId', 'statusBasis', 'returnReason', 'updatedAt',
            'statusFlags', 'flagActions', 'inspectionDue', 'edit', 'canCreateItem', 'canDelete']) {
            rec[key] = fresh[key];
        }
        return true;
    }
    catch {
        rec.canEdit = false;
        rec.needsReload = true;
        rec.transitions = [];
        return false;
    }
}
export function isVersionMismatch(e) {
    return e instanceof ApiError && e.status === 409 && VERSION_CONFLICTS.includes(String(e.code));
}
function takeVersion(rec, oi, answer) {
    if (!answer?.version)
        return;
    rec.version = answer.version;
    oi.version = answer.version;
    if (oi.src)
        oi.src.version = answer.version;
}
export async function resolveStaleCard(ctx) {
    const reload = await ctx.host.confirm({
        title: translate('cards.concurrentEdit'),
        text: translate('cards.concurrentEditText') + ' ' + translate('cards.reloadCardQuestion'),
        okLabel: translate('cards.reloadCard'),
    });
    if (!reload) {
        ctx.toast(translate('cards.changesUnsaved'), 'warn');
        return false;
    }
    try {
        await reloadCard(ctx.rec);
        ctx.rec.partiesDraft = null;
        ctx.render();
        ctx.toast(translate('cards.cardReloaded'), 'ok');
        return true;
    }
    catch (e) {
        ctx.toast(e.message || translate('cards.cardReloadError'), 'warn');
        return false;
    }
}
const ITEM_REF = {
    buildType: { path: '/build_type_id', dict: 'BuildType' },
    resCat: { path: '/res_cat_id', dict: 'ResBuildCat' },
    catClass: { path: '/cat_class_id', dict: 'Catclass' },
    mansardType: { path: '/mansard_type_id', dict: 'MansardType' },
    status: { path: '/status_id', dict: 'StatusBuild' },
};
const ITEM_MASK = {
    heating: { path: '/heating_mask', dict: 'Heating' },
    utilities: { path: '/engineering_mask', dict: 'Engineering' },
    tempMode: { path: '/temp_mode_mask', dict: 'TempMode' },
};
const ITEM_TEXT = {
    name: '/name',
    letter: '/letter',
    eni: '/eni',
    disComment: '/discrepancy_comment',
    heatingOther: '/heating_other',
    mansardTypeOther: '/mansard_type_other',
};
const ITEM_BALANCE_NUM = {
    balanceCost: '/balance_cost',
    balanceRate: '/balance_rate',
};
const balanceNum = (v) => {
    const text = String(v ?? '').trim();
    return text === '' ? null : num(text);
};
const ITEM_BALANCE_TEXT = {
    balanceCurrency: '/balance_currency',
    balanceDate: '/balance_date',
    balanceSource: '/balance_source',
};
const ITEM_FLAG = {
    dis: '/is_discrepancy',
    residential: '/is_residential',
};
let dictIndex = null;
let dictPending = null;
let dictGeneration = 0;
function indexCodes() {
    const codes = new Set([
        ...Object.values(ITEM_REF).map((r) => r.dict),
        ...Object.values(ITEM_MASK).map((r) => r.dict),
        ...Object.keys(STRUCT_DICT),
        'WearLevel',
        'ItemKind',
    ]);
    return [...codes];
}
const WEAR_EMPTY = new Set(['', 'Не указано']);
const STRUCT_DICT = {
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
async function ensureItemDictionaries(extra) {
    const want = [...new Set([...indexCodes(), ...(extra || [])])];
    const missing = dictIndex ? want.filter((c) => !(c in dictIndex)) : want;
    if (!missing.length)
        return dictIndex;
    if (dictPending) {
        await dictPending;
        return ensureItemDictionaries(extra);
    }
    const current = dictGeneration;
    dictPending = loadBatch(missing)
        .then((body) => {
        if (current !== dictGeneration)
            throw metadataError(false);
        if (missing.some((code) => !Array.isArray(body?.[code]?.values)))
            throw metadataError();
        const index = dictIndex || {};
        Object.entries(body || {}).forEach(([code, d]) => {
            const byName = {};
            (d.values || []).forEach((v) => { byName[v.original_name ?? v.name] = { id: v.id, bit: v.bit_order }; });
            index[code] = byName;
        });
        dictIndex = index;
        return index;
    })
        .finally(() => { if (current === dictGeneration)
        dictPending = null; });
    return dictPending;
}
export async function itemChoices() {
    const index = await ensureItemDictionaries();
    const names = (code) => Object.keys(index[code] || {});
    const out = { wear: names('WearLevel'), struct: {} };
    Object.entries(ITEM_REF).forEach(([key, ref]) => { out[key] = names(ref.dict); });
    Object.entries(ITEM_MASK).forEach(([key, ref]) => { out[key] = names(ref.dict); });
    Object.entries(STRUCT_DICT).forEach(([code, key]) => { out.struct[key] = names(code); });
    return out;
}
export function resetItemDictionaries(index) {
    dictGeneration += 1;
    dictPending = null;
    dictIndex = index || null;
}
onMetadataInvalidated(() => resetItemDictionaries());
let dryRun = false;
export function itemOpsDry(oi) {
    dryRun = true;
    try {
        return itemOps(oi);
    }
    finally {
        dryRun = false;
    }
}
function metadataError(reset = true) {
    if (reset && !dryRun)
        invalidateMetadata();
    return new ApiError(0, 'metadata', translate('cards.unknownFormValues'));
}
function refId(code, name, { soft = false } = {}) {
    const v = (dictIndex && dictIndex[code] || {})[name];
    if (name != null && name !== '' && !v) {
        if (soft)
            return null;
        throw metadataError();
    }
    return v ? v.id : null;
}
function maskOf(code, names) {
    const byName = (dictIndex && dictIndex[code]) || {};
    let mask = 0;
    const seen = new Set();
    (names || []).forEach((n) => {
        const v = byName[n];
        if (!v || v.bit == null)
            throw metadataError();
        if (seen.has(v.bit))
            return;
        seen.add(v.bit);
        mask += Number(v.bit);
    });
    return mask;
}
function measuresOf(oi) {
    const src = (oi.src && oi.src.measures) || [];
    const wanted = {};
    Object.entries(AREA_BY_MEASURE).forEach(([code, key]) => { wanted[code] = (oi.areas || {})[key]; });
    const areas = oi.areas || {};
    if (oi.card === 'land' && areas.pravo != null && areas.pravo !== areas.pud)
        wanted.AreaPud = areas.pravo;
    Object.entries(HEIGHT_BY_MEASURE).forEach(([code, key]) => { wanted[code] = (oi.heights || {})[key]; });
    const years = String(oi.year || '').split(',').map((y) => parseInt(y, 10)).filter(Boolean);
    const rows = [];
    const done = new Set();
    const edited = {};
    Object.keys(wanted).forEach((code) => {
        const list = src.filter((m) => m.measure_type && m.measure_type.code === code);
        const one = list.find((m) => m.chosen) || list[0];
        if (one)
            edited[code] = one;
    });
    src.forEach((m) => {
        const code = m.measure_type && m.measure_type.code;
        const row = {
            measure_type_id: m.measure_type && m.measure_type.id,
            value: Number(m.value),
            source_document_id: m.document_id ?? null,
            chosen: !!m.chosen,
        };
        if (code === YEAR_MEASURE) {
            row.chosen = false;
            if (years.includes(Math.trunc(Number(m.value))))
                rows.push(row);
            return;
        }
        if (!(code in wanted)) {
            rows.push(row);
            return;
        }
        done.add(code);
        if (edited[code] !== m) {
            rows.push(row);
            return;
        }
        const v = numOrNull(wanted[code]);
        if (v == null)
            return;
        row.value = v;
        rows.push(row);
    });
    Object.entries(wanted).forEach(([code, value]) => {
        if (done.has(code))
            return;
        const v = numOrNull(value);
        const id = pointId(code);
        if (v == null)
            return;
        if (id == null)
            throw metadataError();
        rows.push({ measure_type_id: id, value: v, source_document_id: null, chosen: true });
    });
    const known = new Set(src.filter((m) => m.measure_type && m.measure_type.code === YEAR_MEASURE)
        .map((m) => Math.trunc(Number(m.value)))
        .filter((y) => years.includes(y)));
    const yearId = pointId(YEAR_MEASURE);
    if (yearId == null && years.some((y) => !known.has(y)))
        throw metadataError();
    if (yearId != null) {
        years.filter((y) => !known.has(y))
            .forEach((y) => rows.push({
            measure_type_id: yearId, value: y, source_document_id: null, chosen: false,
        }));
    }
    return rows;
}
function structureOf(oi) {
    const snapshot = new Map(((oi.src && oi.src.structure) || [])
        .filter((s) => s.element && s.element.code)
        .map((s) => [s.element.code, s]));
    const rows = [];
    const codes = new Set([...Object.keys(STRUCT_DICT), ...Object.keys(WEAR_BY_ELEMENT)]);
    codes.forEach((code) => {
        const snap = snapshot.get(code);
        const materialKey = STRUCT_DICT[code];
        const chosen = materialKey ? (oi.struct || {})[materialKey] : null;
        const materials = chosen || (snap ? (snap.values || []).map((v) => v.name) : []);
        const id = (snap && snap.element.id) || pointId(code);
        const wearKey = WEAR_BY_ELEMENT[code];
        const wearName = wearKey && oi.wear && wearKey in oi.wear
            ? oi.wear[wearKey]
            : (snap && snap.wear_level ? snap.wear_level.name : null);
        if (!id) {
            if (materials.length || (materialKey && oi.structOther?.[materialKey]) || !WEAR_EMPTY.has(wearName || ''))
                throw metadataError();
            return;
        }
        const row = {
            element_id: id,
            materials_mask: materialKey ? maskOf(code, materials) : 0,
            material_other: (materialKey && (oi.structOther || {})[materialKey]) || null,
            wear_level_id: WEAR_EMPTY.has(wearName || '') ? null : refId('WearLevel', wearName),
            wear_percent: snap ? snap.wear_percent ?? null : null,
        };
        if (row.materials_mask !== 0 || row.material_other || row.wear_level_id)
            rows.push(row);
    });
    return rows;
}
function floorsOf(oi) {
    return (oi.floorList || []).map((f, i) => ({
        ...(f.id != null ? { id: Number(f.id) } : {}),
        category: f.cat || 'over',
        name: f.name || '',
        sort_order: i + 1,
        is_auto: !!f.on,
        area_tp: numOrNull(f.area),
        area_build: numOrNull(f.areaBuild),
        height_ext: numOrNull(f.hExt),
        height_int: numOrNull(f.hInt),
        mansard_type_id: f.cat === 'mansard' ? refId('MansardType', f.mansardType) : null,
    }));
}
function attrSlots(code, type, value) {
    const row = { value_id: null, value_mask: null, number: null, text: null };
    switch (type) {
        case 'multiple':
            row.value_mask = maskOf(code, value);
            break;
        case 'numeric':
        case 'decimal':
            row.number = numOrNull(value);
            break;
        case 'string':
            row.text = String(value ?? '').trim() || null;
            break;
        default: row.value_id = refId(code, value);
    }
    return row;
}
const ATTR_DERIVED = {
    OiCategoryGroups: (oi) => (oi.oiCategory === undefined ? undefined : oiCategoryParts(oi.oiCategory).OiCategoryGroups),
    OiCategoryClass: (oi) => (oi.oiCategory === undefined ? undefined : oiCategoryParts(oi.oiCategory).OiCategoryClass),
    OiCategoryOther: (oi) => (oi.oiCategory === undefined ? undefined : oiCategoryParts(oi.oiCategory).OiCategoryOther),
    LandImprovements: (oi) => (oi.improvements === undefined ? undefined : improvementNames(oi.improvements)),
    OiSpecials: (oi) => (oi.specials === undefined ? undefined
        : jsonOf(oi.specials.filter((x) => (x.text || '').trim()).map(({ text, date }) => ({ text, date })))),
    ApartmentLayouts: (oi) => (oi.card !== 'apartment' || oi.plans === undefined ? undefined
        : jsonOf(oi.plans.filter((x) => (x.name || '').trim()).map(({ name, date }) => ({ name, date })))),
    BuildingKind: (oi) => (oi.litKind === undefined ? undefined : kindValue(oi.litKind)),
    BuildingZones: (oi) => (oi.zones === undefined ? undefined : zonesRaw(oi)),
    ...Object.fromEntries(Object.entries(SIGN_CODES).map(([code, key]) => [code, (oi) => {
            if (oi.capSigns === undefined)
                return undefined;
            const v = oi.capSigns[key];
            return MULTI_SIGNS.has(key) ? [].concat(v || []).filter(Boolean) : (Array.isArray(v) ? v[0] || '' : v || '');
        }])),
};
function jsonOf(list) {
    return list.length ? JSON.stringify(list) : '';
}
const ATTR_CODES = [...new Set([
        ...Object.keys(ATTR_FIELD), ...Object.keys(APT_FIELD), ...Object.keys(ATTR_DERIVED),
    ])];
function fieldSource(code, oi, apt) {
    const derived = ATTR_DERIVED[code];
    if (derived)
        return { field: { key: 'value' }, from: { value: derived(oi) } };
    const inApt = APT_FIELD[code];
    const inOi = ATTR_FIELD[code];
    if (inApt && (!inOi || oi.card === 'apartment'))
        return { field: inApt, from: apt };
    return inOi ? { field: inOi, from: oi } : null;
}
function newAttributes(oi) {
    const apt = oi.apartment || {};
    const have = new Set(((oi.src && oi.src.attributes) || [])
        .map((a) => a.point && a.point.code).filter(Boolean));
    const out = [];
    const add = (code, field, from) => {
        if (have.has(code))
            return;
        const value = from[field.key];
        const hasValue = Array.isArray(value) ? value.length > 0 : value != null && String(value).trim() !== '';
        if (!hasValue && !(field.other && from[field.other]))
            return;
        const info = pointInfo(code);
        if (!info?.id || !['single', 'multiple', 'numeric', 'decimal', 'string'].includes(info.type))
            throw metadataError();
        const row = attrSlots(code, info.type, from[field.key]);
        if (row.value_id == null && row.number == null && !row.text && !row.value_mask)
            return;
        out.push({
            data_point_id: info.id,
            ...row,
            manual_text: (field.other && from[field.other]) || null,
        });
    };
    ATTR_CODES.forEach((code) => {
        const src = fieldSource(code, oi, apt);
        if (src)
            add(code, src.field, src.from);
    });
    return out;
}
function attributesOf(oi) {
    const apt = oi.apartment || {};
    return ((oi.src && oi.src.attributes) || []).map((a) => {
        const code = a.point && a.point.code;
        const row = {
            data_point_id: a.point && a.point.id,
            value_id: a.value ? a.value.id : null,
            value_mask: null,
            number: a.number ?? null,
            text: a.text ?? null,
            manual_text: a.manual_text ?? null,
        };
        if (a.data_type === 'multiple') {
            row.value_mask = maskOf(code, (a.values || []).map((v) => v.name));
        }
        const field = fieldSource(code, oi, apt);
        if (!field)
            return row;
        const value = field.from[field.field.key];
        if (value === undefined)
            return row;
        if (!row.data_point_id || !['single', 'multiple', 'numeric', 'decimal', 'string'].includes(a.data_type))
            throw metadataError();
        switch (a.data_type) {
            case 'multiple':
                row.value_mask = maskOf(code, value);
                break;
            case 'numeric':
            case 'decimal':
                row.number = numOrNull(value);
                break;
            case 'string':
                row.text = String(value ?? '').trim() || null;
                break;
            default: {
                const id = refId(code, value);
                if (id == null && row.value_id != null && oi.trackClears && !(oi.cleared && oi.cleared.has(field.field.key))) {
                    console.warn('[E-state] пустое поле не снимает признак', code, oi.id);
                    return row;
                }
                row.value_id = id;
            }
        }
        if (field.field.other)
            row.manual_text = field.from[field.field.other] || null;
        return row;
    })
        .concat(newAttributes(oi))
        .filter((row) => row.value_id != null || row.number != null
        || (row.text != null && row.text !== '') || (row.value_mask != null && row.value_mask !== 0));
}
function attributeDicts(oi) {
    const codes = ((oi.src && oi.src.attributes) || [])
        .filter((a) => a.data_type === 'single' || a.data_type === 'multiple')
        .map((a) => a.point && a.point.code)
        .filter(Boolean);
    ATTR_CODES.forEach((code) => {
        const info = pointInfo(code);
        if (info && (info.type === 'single' || info.type === 'multiple'))
            codes.push(code);
    });
    return [...new Set(codes)];
}
export function itemOps(oi) {
    const ops = [];
    const src = oi.src || {};
    if ('landId' in oi && (oi.landId || null) !== (src.land_item_id == null ? null : String(src.land_item_id))) {
        if (oi.landId && !/^\d+$/.test(String(oi.landId)))
            throw new ApiError(0, 'land_unsaved', translate('cards.saveLandFirst'));
        ops.push({ op: 'replace', path: '/land_item_id', value: oi.landId ? Number(oi.landId) : null });
    }
    Object.entries(ITEM_TEXT).forEach(([key, path]) => {
        const now = oi[key] == null ? '' : String(oi[key]).trim();
        ops.push(now === '' ? { op: 'remove', path } : { op: 'replace', path, value: now });
    });
    Object.entries(ITEM_BALANCE_NUM).forEach(([key, path]) => {
        const value = balanceNum(oi[key]);
        ops.push(value == null ? { op: 'remove', path } : { op: 'replace', path, value });
    });
    Object.entries(ITEM_BALANCE_TEXT).forEach(([key, path]) => {
        const now = oi[key] == null ? '' : String(oi[key]).trim();
        const empty = now === '' || (key === 'balanceCurrency' && balanceNum(oi.balanceCost) == null);
        ops.push(empty ? { op: 'remove', path } : { op: 'replace', path, value: now });
    });
    Object.entries(ITEM_FLAG).forEach(([key, path]) => {
        ops.push({ op: 'replace', path, value: !!oi[key] });
    });
    Object.entries(ITEM_REF).forEach(([key, ref]) => {
        const id = refId(ref.dict, oi[key], { soft: ref.path === '/status_id' });
        if (id == null) {
            if (ref.path !== '/status_id')
                ops.push({ op: 'remove', path: ref.path });
            return;
        }
        ops.push({ op: 'replace', path: ref.path, value: id });
    });
    Object.entries(ITEM_MASK).forEach(([key, ref]) => {
        ops.push({ op: 'replace', path: ref.path, value: maskOf(ref.dict, oi[key]) });
    });
    if ('gps' in oi) {
        const was = src.gps ? `${src.gps.lat},${src.gps.lon}` : '';
        const now = oi.gps ? `${oi.gps.lat},${oi.gps.lon}` : '';
        if (was !== now)
            ops.push(now === '' ? { op: 'remove', path: '/gps' } : { op: 'replace', path: '/gps', value: oi.gps });
    }
    const fresh = !isSaved(oi);
    if (fresh || src.measures)
        ops.push({ op: 'replace', path: '/measures', value: measuresOf(oi) });
    if (fresh || src.structure)
        ops.push({ op: 'replace', path: '/structure', value: structureOf(oi) });
    if (fresh || src.attributes)
        ops.push({ op: 'replace', path: '/attributes', value: attributesOf(oi) });
    if (oi.floorList)
        ops.push({ op: 'replace', path: '/floors', value: floorsOf(oi) });
    return ops;
}
const ITEM_KIND_BY_CARD = {
    land: 'Земельный участок',
    apartment: 'Квартира',
    building: 'Строение',
    aux: 'Вспомогательная постройка',
};
function itemBody(ops) {
    const body = {};
    ops.forEach((o) => {
        if (o.op !== 'replace')
            return;
        body[o.path.slice(1)] = o.value;
    });
    return body;
}
export function isSaved(oi) {
    return /^\d+$/.test(String(oi && oi.id));
}
export async function saveItem(rec, oi) {
    requireFreshCard(rec);
    const current = dictGeneration;
    await ensureDataPoints();
    await ensureItemDictionaries(attributeDicts(oi));
    if (current !== dictGeneration)
        throw metadataError(false);
    const ops = itemOps(oi);
    if (!ops.length)
        return { saved: false, refreshed: true };
    if (!isSaved(oi)) {
        const body = itemBody(ops);
        body.version = rec.version || null;
        body.kind_id = refId('ItemKind', ITEM_KIND_BY_CARD[oi.card] || 'Строение');
        const created = await apiPost(`/cards/${encodeURIComponent(rec.id)}/items`, body);
        if (created?.id != null)
            oi.id = String(created.id);
        takeVersion(rec, oi, created);
        return { saved: true, refreshed: await refreshAfterWrite(rec) };
    }
    const updated = await apiPatch(`/cards/${encodeURIComponent(rec.id)}/items/${encodeURIComponent(oi.id)}`, [
        { op: 'replace', path: '/version', value: rec.version || '' },
        ...ops,
    ]);
    takeVersion(rec, oi, updated);
    return { saved: true, refreshed: await refreshAfterWrite(rec) };
}
export async function deleteItem(rec, oi) {
    requireFreshCard(rec);
    if (!isSaved(oi))
        return { refreshed: true };
    await apiDelete(`/cards/${encodeURIComponent(rec.id)}/items/${encodeURIComponent(oi.id)}?version=${encodeURIComponent(rec.version || '')}`);
    return { refreshed: await refreshAfterWrite(rec) };
}
export async function saveLandLink(rec, oi, landId) {
    requireFreshCard(rec);
    const land = landId ? rec.oi.find((item) => String(item.id) === String(landId)) : null;
    if ((oi.card !== 'building' && oi.card !== 'aux') || (landId && land?.card !== 'land')) {
        throw new ApiError(0, 'land_link_invalid', translate('cards.linkBuildingOnly'));
    }
    if (!isSaved(oi) || (landId && !/^\d+$/.test(String(landId)))) {
        throw new ApiError(0, 'land_unsaved', translate('cards.saveBuildingLand'));
    }
    const updated = await apiPatch(`/cards/${encodeURIComponent(rec.id)}/items/${encodeURIComponent(oi.id)}`, [
        { op: 'replace', path: '/version', value: rec.version || '' },
        { op: 'replace', path: '/land_item_id', value: landId ? Number(landId) : null },
    ]);
    oi.landId = landId == null ? null : String(landId);
    if (oi.src)
        oi.src.land_item_id = landId == null ? null : Number(landId);
    takeVersion(rec, oi, updated);
    return refreshAfterWrite(rec, true);
}
export async function commitItem(ctx, oi) {
    const btn = ctx.scope.$('[data-save-oi]');
    if (btn)
        btn.disabled = true;
    const wasId = oi.id;
    try {
        const result = await saveItem(ctx.rec, oi);
        if (oi.id !== wasId)
            ctx.navigate({ rest: ['oi', String(oi.id)], replace: true });
        else
            ctx.render();
        ctx.toast(result.refreshed ? translate('cards.itemSaved') : translate('cards.itemSavedReloadError'), result.refreshed ? 'ok' : 'warn');
    }
    catch (e) {
        if (isVersionMismatch(e))
            await resolveStaleCard(ctx);
        else
            ctx.toast(e.message || translate('cards.itemSaveError'), 'warn');
    }
    finally {
        const again = ctx.scope.$('[data-save-oi]');
        if (again)
            again.disabled = !!ctx.rec.needsReload;
    }
}
