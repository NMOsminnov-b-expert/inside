import { auditColumns, auditPage, bindAuditFields, bindAuditTools } from './auditFilters.js';
import { cardStatusLabel, statusTone } from './chip.js';
import { getFormatLocale } from '../localization/index.js';
import { t as translate } from '../localization/index.js';
import { apiGet } from './api.js';
import { esc } from './dom.js';
import { columnVarsStyle, cellStyle, bindColumnResize, colVar, columnWidth } from './columns.js';
import { headHTML, pagerHTML, PAGE_SIZES as HISTORY_SIZES } from './dataTable.js';
const TIME_MIN_WIDTH = 90;
const HIST_COLUMNS = [
    { key: 'time', label: translate('cards.time'), width: 96, minWidth: TIME_MIN_WIDTH },
    { key: 'actor', label: translate('cards.employee'), width: 200, minWidth: 120 },
    { key: 'place', label: translate('cards.where'), width: 220, minWidth: 120 },
    { key: 'what', label: translate('cards.what'), width: 180, minWidth: 100 },
    { key: 'old', label: translate('cards.before'), width: 200, minWidth: 100 },
    { key: 'new', label: translate('cards.after'), width: 200, minWidth: 100 },
];
const WIDTHS_KEY = (mode) => `inside.hist.${mode}.widths`;
const widthsCache = {};
function histWidths(mode) {
    if (widthsCache[mode])
        return widthsCache[mode];
    try {
        const widths = JSON.parse(localStorage.getItem(WIDTHS_KEY(mode)) || '{}');
        if (widths.time != null && widths.time < TIME_MIN_WIDTH)
            widths.time = TIME_MIN_WIDTH;
        widthsCache[mode] = widths;
    }
    catch {
        widthsCache[mode] = {};
    }
    return widthsCache[mode];
}
function saveHistWidths(mode) {
    try {
        localStorage.setItem(WIDTHS_KEY(mode), JSON.stringify(widthsCache[mode] || {}));
    }
    catch { }
}
const cache = new Map();
export const HISTORY_PAGE = 25;
const DOCUMENT_ROWS = "(subject_type eq 'document' or startswith(kind,'document'))";
const VALUATION_ROWS = "(startswith(kind,'valuation') or startswith(kind,'cost_calc'))";
const EDIT_ROWS = `kind ne 'status_changed' and not ${DOCUMENT_ROWS} and not ${VALUATION_ROWS}`;
const SCOPE_FILTERS = {
    status: "kind eq 'status_changed'",
    documents: DOCUMENT_ROWS,
    changes: `kind ne 'status_changed' and not ${DOCUMENT_ROWS}`,
    oc: `${EDIT_ROWS} and card_item_id eq null`,
    oi: `${EDIT_ROWS} and card_item_id ne null`,
    valuation: VALUATION_ROWS,
    movable: "kind ne 'status_changed'",
};
const CLIENT_SPLIT = {
    oc: { where: EDIT_ROWS, keep: (i) => i.card_item_id == null },
    oi: { where: EDIT_ROWS, keep: (i) => i.card_item_id != null },
};
function scopeWhere(scope, itemId, itemKind) {
    const parts = [SCOPE_FILTERS[scope]];
    if (itemId)
        parts.push(`card_item_id eq ${Number(itemId)}`);
    if (MOVABLE_KINDS[itemKind])
        parts.push(`item_kind eq '${itemKind}'`);
    return parts.filter(Boolean).join(' and ') || undefined;
}
const MOVABLE_KINDS = {
    MovableList: 'movableList',
    Movable: 'movableUnit',
    LineModule: 'lineModule',
    Vehicle: 'vehicle',
    VehicleModule: 'vehicleModule',
};
export const isMovableKind = (code) => !!MOVABLE_KINDS[code];
export const itemKindLabel = (code) => (MOVABLE_KINDS[code] ? translate(`cards.auditKind.${MOVABLE_KINDS[code]}`) : '');
const movableRow = (item) => isMovableKind(item.item_kind)
    && !['document', 'note'].includes(item.subject_type);
function dayStart(ymd, shift = 0) {
    const d = new Date(`${ymd}T00:00:00`);
    if (Number.isNaN(d.getTime()))
        return null;
    d.setDate(d.getDate() + shift);
    return d.toISOString();
}
export function historyQuery({ skip = 0, top = HISTORY_PAGE, actorId, from, to, text, where } = {}) {
    const parts = where ? [`(${where})`] : [];
    if (actorId)
        parts.push(`actor/id eq ${Number(actorId)}`);
    const since = from && dayStart(from);
    if (since)
        parts.push(`at ge ${since}`);
    const until = to && dayStart(to, 1);
    if (until)
        parts.push(`at lt ${until}`);
    const query = new URLSearchParams({ $top: String(top), $skip: String(skip) });
    if (parts.length)
        query.set('$filter', parts.join(' and '));
    if (text && text.trim())
        query.set('$search', text.trim());
    return query;
}
export function historyOf(cardId, onLoad, opts = {}) {
    const scope = opts.scope || 'all';
    const page = Math.max(1, opts.page || 1);
    const size = opts.size || HISTORY_PAGE;
    const actorId = opts.actorId || '';
    const from = opts.from || '';
    const to = opts.to || '';
    const text = (opts.text || '').trim();
    const itemId = opts.itemId || '';
    const itemKind = opts.itemKind || '';
    const key = `${cardId}|${scope}|${page}|${size}|${actorId}|${from}|${to}|${text}|${itemId}|${itemKind}|${JSON.stringify(opts.fields)}`;
    const hit = cache.get(key);
    if (hit) {
        if (onLoad)
            hit.onLoad.add(onLoad);
        return hit;
    }
    const state = {
        loading: true, error: null, items: [], total: 0, page, size, scope,
        onLoad: new Set(onLoad ? [onLoad] : []),
    };
    cache.set(key, state);
    const ask = (where) => auditPage(cardHistory(cardId), {
        skip: (page - 1) * size, top: size, actorId, from, to, text, where,
    }, cardDefs(scope), opts.fields).then((body) => {
        state.items = Array.isArray(body) ? body : (body && body.items) || [];
        state.total = (((body || {}).metadata || {}).pagination || {}).total_count ?? state.items.length;
    });
    ask(scopeWhere(scope, itemId, itemKind))
        .catch((e) => {
        const split = CLIENT_SPLIT[scope];
        if (!(e && e.status === 400 && (split || itemId || itemKind)))
            throw e;
        return ask(split ? split.where : SCOPE_FILTERS[scope]).then(() => {
            state.items = state.items.filter((i) => (!split || split.keep(i))
                && (!itemId || String(i.card_item_id) === String(itemId))
                && (!itemKind || i.item_kind === itemKind));
            state.clientSplit = true;
        });
    })
        .catch((e) => { state.error = e; })
        .finally(() => {
        state.loading = false;
        const subs = [...state.onLoad];
        state.onLoad.clear();
        subs.forEach((fn) => fn());
    });
    return state;
}
export function forgetHistory(cardId) {
    forgetActors(cardId);
    [...cache.keys()]
        .filter((key) => key.startsWith(`${cardId}|`))
        .forEach((key) => cache.delete(key));
}
const actorName = (actor) => (actor && actor.name) || translate('cards.system');
const FIELD_LABELS = {
    eni: translate('cards.eni'),
    address: translate('cards.address'),
    podved: translate('cards.subordinate'),
    subordination_id: translate('cards.subordinationShort'),
    purpose_tp: translate('cards.purpose'),
    institution_id: translate('cards.institution'),
    region_id: translate('cards.region'),
    district_id: translate('cards.district'),
    city_id: translate('cards.cityVillage'),
    category_id: translate('cards.cardCategory'),
    resp_gov_user_id: translate('cards.institutionResponsible'),
    resp_cod_user_id: translate('cards.dataCentreResponsible'),
    resp_appraiser_user_id: translate('cards.appraiser'),
    resp_inspector_user_id: translate('cards.inspector'),
    type_id: translate('cards.assessmentKind'),
    is_complex: translate('cards.propertyComplex'),
    owners: translate('cards.owners'),
    users: translate('cards.users'),
    gps: translate('cards.coordinates'),
    version: translate('cards.version'),
    kind_id: translate('cards.propertyKind'),
    land_item_id: translate('cards.land'),
    name: translate('cards.name'),
    letter: translate('cards.letter'),
    origin: translate('cards.dataSource'),
    status_id: translate('cards.buildingStatus'),
    build_type_id: translate('cards.buildingPosition'),
    mansard_type_id: translate('cards.mansardType'),
    mansard_type_other: translate('cards.mansardTypeOther'),
    heating_mask: translate('cards.heating'),
    heating_other: translate('cards.heatingOther'),
    engineering_mask: translate('cards.utilities'),
    temp_mode_mask: translate('cards.temperature'),
    res_cat_id: translate('cards.residentialCategory'),
    cat_class_id: translate('cards.buildingClass'),
    is_residential: translate('cards.isResidential'),
    is_discrepancy: translate('cards.inspectionDiscrepancy'),
    discrepancy_comment: translate('cards.discrepancyComment'),
    comment: translate('cards.comment'),
    qty: translate('cards.auditField.qty'),
    balance_cost: translate('cards.auditField.balanceCost'),
    balance_currency: translate('cards.auditField.balanceCurrency'),
    balance_rate: translate('cards.auditField.balanceRate'),
    balance_date: translate('cards.auditField.balanceDate'),
    balance_source: translate('cards.auditField.balanceSource'),
    contacts: translate('cards.auditField.contacts'),
    parent_item_id: translate('cards.auditField.parent'),
    text: translate('cards.noteText'),
    done: translate('cards.completedMark'),
    features: translate('cards.features'),
    microdistrict: translate('cards.microdistrict'),
    street: translate('cards.street'),
    house: translate('cards.house'),
    flat: translate('cards.apartment'),
    address_source: translate('cards.auditField.addressSource'),
    cadastre_addr: translate('cards.auditField.cadastreAddr'),
    cadastre_addr_kg: translate('cards.auditField.cadastreAddrKg'),
    cadastre_eni: translate('cards.auditField.cadastreEni'),
    target: translate('cards.auditField.noteTarget'),
    flag_unverified_reason: translate('cards.auditField.flagReason'),
    flag_discrepancy_reason: translate('cards.auditField.flagReason'),
    report_formed_reason: translate('cards.auditField.flagReason'),
    legal_check_id_reason: translate('cards.auditField.flagReason'),
    AreaTp: translate('cards.passportArea'),
    AreaPud: translate('cards.titleArea'),
    AreaPravoUd: translate('cards.certificateArea'),
    AreaFact: translate('cards.actualArea'),
    AreaBuild: translate('cards.buildingFootprint'),
    HeightExt: translate('cards.externalHeight'),
    HeightInt: translate('cards.internalHeight'),
    YearBuilt: translate('cards.buildYear'),
    FloorCount: translate('cards.floorCount'),
    StructFoundation: translate('cards.foundation'),
    StructPlinth: translate('cards.plinth'),
    StructWalls: translate('cards.externalWalls'),
    StructWallsInt: translate('cards.internalWalls'),
    StructCeilings: translate('cards.ceilings'),
    StructRoof: translate('cards.roof'),
    StructFloors: translate('cards.floorFinish'),
    StructWindows: translate('cards.windows'),
    StructDoors: translate('cards.doors'),
    StructFinish: translate('cards.finish'),
    StructInsulation: translate('cards.insulation'),
    StructHeatingWear: translate('cards.heatingWear'),
};
const DOCUMENT_FIELD_LABELS = {
    name: translate('cards.name'),
    kind_id: translate('cards.documentType'),
    category_id: translate('cards.documentCategory'),
    number: translate('cards.documentNumber'),
    doc_date: translate('cards.documentDate'),
    status_id: translate('cards.condition'),
    institution_id: translate('cards.institution'),
    owner_name: translate('cards.holder'),
    reg_authority: translate('cards.registrationAuthority'),
    reg_date: translate('cards.registrationDate'),
    affiliation: translate('cards.affiliation'),
    card_item_id: translate('cards.object'),
    data: translate('cards.additionalInfo'),
    archived_at: translate('cards.archivedAt'),
};
const FLOOR_CATEGORIES = { over: translate('cards.aboveGround'), under: translate('cards.belowGround'), mansard: translate('cards.attic') };
export function fieldLabel(field, subjectType) {
    if (!field)
        return translate('cards.field');
    if (COST_SUBJECTS.has(subjectType))
        return costFieldLabel(field);
    if (subjectType === 'document' && DOCUMENT_FIELD_LABELS[field])
        return DOCUMENT_FIELD_LABELS[field];
    if (FIELD_LABELS[field])
        return FIELD_LABELS[field];
    if (field.startsWith('extra:'))
        return translate('cards.auditField.extra', { label: field.slice(6) });
    if (field.startsWith('floor:')) {
        const parts = field.split(':');
        const category = FLOOR_CATEGORIES[parts[1]];
        const name = parts.slice(2).join(':') || translate('cards.unnamed');
        return category ? `${name} (${category})` : name;
    }
    if (field.startsWith('data.'))
        return translate('cards.otherDetails', { value1: field.slice(5) });
    return field;
}
const COST_SUBJECTS = new Set(['valuation', 'cost_calc']);
const COST_RESULTS = new Set(['ready_cost', 'loan_cost', 'investor_profit', 'replacement_cost', 'total_wear_cost',
    'residual_cost', 'residual_usd', 'residual_per_m2', 'residual_usd_per_m2', 'construction_cost', 'physical_wear']);
const COST_SHARES = new Set(['loan_rate', 'loan_share', 'profit', 'functional_wear', 'external_wear', 'physical_manual', 'physical_wear']);
const COST_EL_PART = { weight: 'cost.t.weight', readiness: 'cost.t.readinessEl', wear: 'cost.t.wearEl' };
const COST_LABEL_KEYS = {
    upvs_table: 'cost.f.upvs',
    unit_basis_id: 'cost.audit.f.unit_basis',
    physical_basis: 'cost.note.physicalBasis',
    functional_basis: 'cost.note.functionalBasis',
    external_basis: 'cost.note.externalBasis',
};
const COST_EL = /^el:(.*):(weight|readiness|wear)$/;
function costFieldLabel(field) {
    const el = COST_EL.exec(field);
    if (el)
        return `${translate('cost.note.element', { name: el[1] })} · ${translate(COST_EL_PART[el[2]])}`;
    const key = COST_LABEL_KEYS[field] || (COST_RESULTS.has(field) ? `cost.r.${field}` : `cost.f.${field}`);
    const label = translate(key, { unit: '' });
    return label === key ? field : label.replace(/,\s*сом\/$/, '');
}
function costValue(field, v) {
    if (v == null || v === '')
        return '—';
    if (field === 'unit')
        return esc(translate(`cost.unit.${v}`));
    if (field === 'has_income')
        return translate(String(v) === 'true' ? 'cost.audit.yes' : 'cost.audit.no');
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || typeof v === 'boolean')
        return esc(String(v));
    if (COST_SHARES.has(field))
        return esc(`${groupNum(Math.round(n * 100 * 1000) / 1000)} %`);
    if (COST_EL.test(field))
        return esc(`${groupNum(n)} %`);
    return esc(groupNum(n));
}
function groupNum(n) {
    const [i, f] = String(n).split('.');
    return i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (f ? ',' + f : '');
}
const LIST_NAME_KEYS = ['letter', 'kind', 'name', 'label', 'text'];
function listSummary(v) {
    const t = String(v).trim();
    if (!t.startsWith('['))
        return null;
    try {
        const list = JSON.parse(t);
        if (!Array.isArray(list))
            return null;
        const names = list.map((row) => {
            if (!row || typeof row !== 'object')
                return String(row);
            return LIST_NAME_KEYS.map((k) => row[k]).filter(Boolean).join(' ');
        }).filter(Boolean);
        return `${list.length}${names.length ? ' · ' + names.slice(0, 4).join(', ') + (names.length > 4 ? '…' : '') : ''}`;
    }
    catch {
        return null;
    }
}
const value = (v) => {
    if (v == null || v === '')
        return '—';
    const list = listSummary(v);
    return esc(list == null ? v : list);
};
const FIELD_SECTIONS = {
    eni: translate('cards.mainParameters'),
    address: translate('cards.mainParameters'),
    purpose_tp: translate('cards.mainParameters'),
    type_id: translate('cards.mainParameters'),
    category_id: translate('cards.mainParameters'),
    institution_id: translate('cards.mainParameters'),
    podved: translate('cards.mainParameters'),
    subordination_id: translate('cards.mainParameters'),
    region_id: translate('cards.location'),
    district_id: translate('cards.location'),
    city_id: translate('cards.location'),
    gps: translate('cards.location'),
    is_complex: translate('cards.compositionType'),
    owners: translate('cards.ownersUsers'),
    users: translate('cards.ownersUsers'),
    resp_gov_user_id: translate('cards.responsible'),
    resp_cod_user_id: translate('cards.responsible'),
    resp_appraiser_user_id: translate('cards.responsible'),
    resp_inspector_user_id: translate('cards.responsible'),
    kind_id: translate('cards.mainParameters'),
    land_item_id: translate('cards.mainParameters'),
    name: translate('cards.mainParameters'),
    letter: translate('cards.mainParameters'),
    origin: translate('cards.mainParameters'),
    status_id: translate('cards.mainParameters'),
    build_type_id: translate('cards.mainParameters'),
    is_residential: translate('cards.mainParameters'),
    res_cat_id: translate('cards.mainParameters'),
    cat_class_id: translate('cards.mainParameters'),
    mansard_type_id: translate('cards.structure'),
    mansard_type_other: translate('cards.structure'),
    heating_mask: translate('cards.structure'),
    heating_other: translate('cards.structure'),
    engineering_mask: translate('cards.structure'),
    temp_mode_mask: translate('cards.structure'),
    microdistrict: translate('cards.location'),
    street: translate('cards.location'),
    house: translate('cards.location'),
    flat: translate('cards.location'),
    address_source: translate('cards.location'),
    cadastre_addr: translate('cards.location'),
    cadastre_addr_kg: translate('cards.location'),
    cadastre_eni: translate('cards.location'),
    is_discrepancy: translate('cards.inspection'),
    discrepancy_comment: translate('cards.inspection'),
    comment: translate('cards.inspection'),
    features: translate('cards.inspection'),
};
const SUBJECT_PREFIX = { document: translate('cards.document'), measure: translate('cards.measurement'), note: translate('cards.noteSingle'),
    contact: translate('cards.contacts.subject') };
const SUBJECT_SECTIONS = {
    structure: translate('cards.structure'),
    attribute: translate('cards.attributes'),
    floor: translate('cards.floorBreakdown'),
};
export function placeOf(item) {
    const subject = item.subject_title || translate('cards.card');
    const prefix = SUBJECT_PREFIX[item.subject_type];
    if (movableRow(item))
        return `${itemKindLabel(item.item_kind)} · ${subject}`;
    if (prefix)
        return `${prefix} · ${subject}`;
    const section = FIELD_SECTIONS[item.field] || SUBJECT_SECTIONS[item.subject_type];
    return section ? `${subject} · ${section}` : subject;
}
const actorsCache = new Map();
export const forgetAllActors = () => actorsCache.clear();
export function actorsFor(cardId, scope, onLoad) {
    const key = `${cardId}|${scope || 'all'}`;
    const hit = actorsCache.get(key);
    if (hit) {
        if (onLoad && hit.loading)
            hit.onLoad.add(onLoad);
        return hit.items;
    }
    const state = { items: [], loading: true, onLoad: new Set(onLoad ? [onLoad] : []) };
    actorsCache.set(key, state);
    const where = (CLIENT_SPLIT[scope] || {}).where || SCOPE_FILTERS[scope];
    const query = where ? `?${new URLSearchParams({ $filter: where })}` : '';
    apiGet(`/cards/${encodeURIComponent(cardId)}/history/actors${query}`)
        .then((body) => { state.items = (body && body.items) || []; })
        .catch(() => { })
        .finally(() => {
        state.loading = false;
        const subs = [...state.onLoad];
        state.onLoad.clear();
        subs.forEach((fn) => fn());
    });
    return state.items;
}
function forgetActors(cardId) {
    [...actorsCache.keys()]
        .filter((key) => key.startsWith(`${cardId}|`))
        .forEach((key) => actorsCache.delete(key));
}
const dayKey = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(getFormatLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
};
const timeOf = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString(getFormatLocale(), { hour: '2-digit', minute: '2-digit' });
};
const noteRowHTML = (item) => {
    const text = item.return_reason || item.basis;
    if (!text)
        return '';
    return `<div class="dtbl-tr hist-note ${item.return_reason ? 'ret' : ''}">
    <div class="dtbl-td hist-wide">
      <span class="hist-note-label">${item.return_reason ? translate('cards.returnReason') : translate('cards.basis')}:</span> ${esc(text)}
    </div>
  </div>`;
};
const td = (col, widths, html, extra = '') => `<div class="dtbl-td ${extra}" style="${cellStyle(col, widths)}">${html}</div>`;
function tdSpan(a, b, widths, html, extra = '') {
    const w = (c) => `var(${colVar(c.key)}, ${columnWidth(c, widths)}px)`;
    const v = `calc(${w(a)} + ${w(b)})`;
    return `<div class="dtbl-td hist-span ${extra}" style="width:${v};flex:0 0 ${v}">${html}</div>`;
}
function historyCells(cols, widths, values, merge = false) {
    return cols.map((col, i) => {
        if (merge && col.key === 'old' && cols[i + 1]?.key === 'new')
            return tdSpan(col, cols[i + 1], widths, values.new);
        if (merge && col.key === 'new' && cols[i - 1]?.key === 'old')
            return '';
        return td(col, widths, values[col.key] ?? '', col.key === 'time' ? 'hist-time' : '');
    }).join('');
}
function statusRowHTML(item, cols, widths) {
    const cells = historyCells(cols, widths, {
        time: esc(timeOf(item.at)),
        actor: esc(actorName(item.actor)),
        place: translate('cards.card'),
        what: `<span class="hist-dot"></span>${translate('cards.status')}`,
        old: value(item.from_status && cardStatusLabel(item.from_status.id, item.from_status.name)),
        new: `<b>${value(item.to_status && cardStatusLabel(item.to_status.id, item.to_status.name))}</b>`,
    });
    return `<div class="dtbl-tr ${item.return_reason ? 'ret' : ''}">${cells}</div>${noteRowHTML(item)}`;
}
function fieldCaption(item) {
    const plain = movableFieldLabel(item) || fieldLabel(item.field, item.subject_type);
    return CARD_ACTIONS[item.kind] ? `${CARD_ACTIONS[item.kind].label}: ${plain}`
        : movableRow(item) ? translate('cards.auditFieldChanged', { kind: itemKindLabel(item.item_kind), field: plain })
            : plain;
}
function fieldRowHTML(item, cols, widths) {
    const label = fieldCaption(item);
    const show = COST_SUBJECTS.has(item.subject_type) ? (v) => costValue(item.field, v)
        : movableRow(item) ? (v) => movableValue(item.field, v)
            : value;
    return `<div class="dtbl-tr">${historyCells(cols, widths, {
        time: esc(timeOf(item.at)),
        actor: esc(actorName(item.actor)),
        place: esc(placeOf(item)),
        what: esc(label),
        old: show(item.old_value),
        new: show(item.new_value),
    })}</div>`;
}
function movableFieldLabel(item) {
    return item.item_kind === 'MovableList' && item.field === 'name' ? translate('cards.auditField.listName') : null;
}
function movableValue(field, v) {
    if (v == null || v === '')
        return '—';
    if (field === 'balance_currency') {
        const key = `cards.auditCurrency.${v}`;
        const label = translate(key);
        return esc(label === key ? v : label);
    }
    if ((field === 'balance_cost' || field === 'balance_rate' || field === 'qty') && Number.isFinite(Number(v)))
        return esc(groupNum(Number(v)));
    return value(v);
}
function actionOf(item) {
    const code = MOVABLE_KINDS[item.item_kind];
    if (code && (item.kind === 'object_item_created' || item.kind === 'object_item_deleted'))
        return {
            label: translate(`cards.auditKind.${code}.${item.kind === 'object_item_created' ? 'created' : 'deleted'}`),
            alarm: item.kind === 'object_item_deleted',
        };
    return CARD_ACTIONS[item.kind];
}
const CARD_ACTIONS = {
    object_created: { label: translate('cards.createdAction'), alarm: false },
    object_deleted: { label: translate('cards.deletedAction'), alarm: true },
    object_item_created: { label: translate('cards.itemCreatedAction'), alarm: false },
    object_item_deleted: { label: translate('cards.itemDeletedAction'), alarm: true },
    note_added: { label: translate('cards.noteCreatedAction'), alarm: false },
    note_removed: { label: translate('cards.noteDeletedAction'), alarm: true },
    document_attached: { label: translate('cards.documentAttachedAction'), alarm: false },
    document_removed: { label: translate('cards.documentRemovedAction'), alarm: true },
    document_file_added: { label: translate('cards.fileAddedAction'), alarm: false },
    document_file_removed: { label: translate('cards.fileRemovedAction'), alarm: true },
    document_linked: { label: translate('cards.documentLinkedAction'), alarm: false },
    document_unlinked: { label: translate('cards.documentUnlinkedAction'), alarm: true },
    valuation_created: { label: translate('cost.audit.created'), alarm: false },
    cost_calc_fixed: { label: translate('cost.audit.fixed'), alarm: false },
    cost_calc_reopened: { label: translate('cost.audit.reopened'), alarm: true },
    cost_calc_params: { label: translate('cost.audit.params'), alarm: false },
};
const isDocument = (i) => (i.kind || '').startsWith('document_')
    || i.subject_type === 'document';
const COST_SUMMARY = {
    cost_calc_fixed: { residual_cost: 'cost.audit.sumResidual', physical_wear: 'cost.audit.sumWear' },
    cost_calc_params: Object.fromEntries(['loan_rate', 'loan_share', 'profit', 'build_years', 'usd_rate', 'eur_rate', 'rub_rate']
        .map((f) => [f, `cost.audit.p.${f}`])),
};
export function costSummaryHTML(raw, kind = 'cost_calc_fixed') {
    const short = COST_SUMMARY[kind];
    if (!short || raw == null)
        return null;
    let data;
    try {
        data = JSON.parse(raw);
    }
    catch {
        return null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data))
        return null;
    const main = Object.keys(short).filter((f) => data[f] != null)
        .map((f) => `${esc(translate(short[f]))} ${costValue(f, data[f])}`);
    if (!main.length)
        return null;
    const all = Object.keys(data).filter((f) => data[f] != null)
        .map((f) => `${esc(costFieldLabel(f))}: ${costValue(f, data[f])}`).join('\n');
    return `<span class="hist-cost" title="${all}">${main.join(' · ')}</span>`;
}
function actionRowHTML(item, action, cols, widths) {
    const cost = COST_SUBJECTS.has(item.subject_type);
    const after = (cost && costSummaryHTML(item.new_value, item.kind)) || value(item.new_value);
    const before = cost && costSummaryHTML(item.old_value, item.kind);
    const head = {
        time: esc(timeOf(item.at)),
        actor: esc(actorName(item.actor)),
        place: esc(placeOf(item)),
        what: `<span class="hist-dot"></span><b>${esc(action.label)}</b>`,
        old: before || '',
        new: before ? `<b>${after}</b>` : after,
    };
    return `<div class="dtbl-tr ${action.alarm ? 'ret' : ''}">${historyCells(cols, widths, head, !before)}</div>`;
}
const SAVE_GAP_MS = 5000;
const sameSave = (head, i) => (head.group || i.group ? head.group === i.group
    : head.subject_id === i.subject_id
        && (head.actor && head.actor.id) === (i.actor && i.actor.id)
        && Math.abs(new Date(head.at) - new Date(i.at)) <= SAVE_GAP_MS);
function groupSaves(rows) {
    const out = [];
    rows.forEach((i) => {
        const last = out[out.length - 1];
        const head = last && last.saves && last.saves[0];
        if (i.kind === 'cost_calc_saved' && head && sameSave(head, i))
            last.saves.push(i);
        else if (i.kind === 'cost_calc_saved')
            out.push({ saves: [i] });
        else
            out.push(i);
    });
    return out.map((g) => (g.saves && g.saves.length === 1 ? g.saves[0] : g));
}
function saveLines(saves) {
    const lines = [];
    const els = new Map();
    saves.forEach((i) => {
        const el = COST_EL.exec(i.field || '');
        if (!el) {
            lines.push({ label: costFieldLabel(i.field), old: costValue(i.field, i.old_value), now: costValue(i.field, i.new_value) });
            return;
        }
        if (!els.has(el[1])) {
            const line = { label: translate('cost.note.element', { name: el[1] }), parts: [] };
            els.set(el[1], line);
            lines.push(line);
        }
        els.get(el[1]).parts.push(i);
    });
    const part = (i, v) => (i[v] == null || i[v] === '' ? null
        : `${esc(translate(`cost.audit.el.${COST_EL.exec(i.field)[2]}`))} ${costValue(i.field, i[v])}`);
    const join = (parts, v) => parts.map((i) => part(i, v)).filter(Boolean).join(' · ') || '—';
    return {
        lines: lines.map((l) => (l.parts ? { label: l.label, old: join(l.parts, 'old_value'), now: join(l.parts, 'new_value'), el: true } : l)),
        elements: els.size,
    };
}
function saveGroupHTML(group, cols, widths) {
    const first = group.saves[0];
    const { lines, elements } = saveLines(group.saves);
    const names = lines.filter((l) => !l.el).map((l) => l.label);
    const gist = [...names, ...(elements ? [translate('cost.audit.elements', { n: elements })] : [])].join(', ');
    const head = `<summary class="dtbl-tr hist-group-head">${historyCells(cols, widths, {
        time: esc(timeOf(first.at)),
        actor: esc(actorName(first.actor)),
        place: esc(placeOf(first)),
        what: `<span class="hist-caret" aria-hidden="true"></span><b>${esc(translate('cost.audit.saved'))}</b>`,
        new: `<span class="hist-gist" title="${esc(gist)}"><b>${esc(translate('cost.audit.edits', { n: group.saves.length }))}</b> ${esc(gist)}</span>`,
    }, true)}</summary>`;
    const body = lines.map((l) => `<div class="dtbl-tr hist-group-row">${historyCells(cols, widths, {
        time: '',
        actor: '',
        place: '',
        what: esc(l.label),
        old: l.old,
        new: l.now,
    })}</div>`).join('');
    return `<details class="hist-group">${head}${body}</details>`;
}
const rowHTML = (i, cols, widths) => (i.saves ? saveGroupHTML(i, cols, widths)
    : i.kind === 'status_changed' ? statusRowHTML(i, cols, widths)
        : CARD_ACTIONS[i.kind] && !(COST_SUBJECTS.has(i.subject_type) && i.field) ? actionRowHTML(i, actionOf(i), cols, widths)
            : fieldRowHTML(i, cols, widths));
export function historyFeedHTML(state, mode = 'all', filtered = false) {
    if (state.loading && !state.items.length)
        return `<div class="hist-empty">${translate('cards.historyLoading')}</div>`;
    if (state.error)
        return `<div class="hist-empty"><b>${translate('cards.historyError')}</b><span>${esc(state.error.message)}</span></div>`;
    const byMode = state.scope && state.scope !== 'all' ? state.items
        : mode === 'status' ? state.items.filter((i) => i.kind === 'status_changed')
            : mode === 'documents' ? state.items.filter(isDocument)
                : mode === 'changes' ? state.items.filter((i) => i.kind !== 'status_changed' && !isDocument(i))
                    : mode === 'field' ? state.items.filter((i) => i.kind === 'field_changed')
                        : state.items;
    const items = byMode;
    if (!items.length)
        return `<div class="hist-empty">${filtered
            ? translate('cards.historyNoMatch')
            : translate('cards.historyEmpty')}</div>`;
    const days = [];
    items.forEach((i) => {
        const key = dayKey(i.at);
        const last = days[days.length - 1];
        if (last && last.key === key)
            last.rows.push(i);
        else
            days.push({ key, rows: [i] });
    });
    const cols = auditColumns(WIDTHS_KEY(mode), HIST_COLUMNS);
    const widths = histWidths(mode);
    return `<div class="hist-box dtbl-box" data-hist-box="${esc(mode)}" style="${columnVarsStyle(cols, widths)}">
    ${headHTML({ cols, widths })}
    <div class="hist-rows">
      ${days.map((d) => `<div class="dtbl-tr hist-day"><div class="dtbl-td hist-wide">${esc(d.key)}</div></div>${groupSaves(d.rows).map((i) => rowHTML(i, cols, widths)).join('')}`).join('')}
    </div>
  </div>
  <div class="dtbl-foot hist-foot">${pagerHTML({
        page: state.page || 1, pageSize: state.size || HISTORY_PAGE,
        total: state.total || 0, sizes: HISTORY_SIZES,
    })}</div>`;
}
export function bindHistoryColumns(scope, mode = 'all') {
    const cols = auditColumns(WIDTHS_KEY(mode), HIST_COLUMNS);
    bindColumnResize(scope, {
        rootSel: `[data-hist-box="${mode}"]`,
        cols,
        onCommit: (widths) => {
            Object.assign(histWidths(mode), widths);
            saveHistWidths(mode);
        },
    });
}
const PHONE_SCOPES = [['all', 'mobile.hist.all'], ['status', 'mobile.hist.status'], ['oc', 'mobile.hist.object'],
    ['oi', 'mobile.hist.items'], ['documents', 'mobile.hist.docs'], ['valuation', 'mobile.hist.valuation']];
const PHONE_SCOPES_MOVABLE = [PHONE_SCOPES[0], PHONE_SCOPES[1]];
const PHONE_PAGE = 30;
const AV_TONES = ['blue', 'violet', 'teal', 'amber', 'green', 'rose'];
const words = (name) => String(name || '').trim().split(/\s+/).filter(Boolean);
const shortName = (name) => { const w = words(name); return w.length < 2 ? w[0] || '' : `${w[0]} ${w.slice(1, 3).map((x) => `${x[0]}.`).join(' ')}`; };
const initialsOf = (name) => words(name).slice(0, 2).map((x) => x[0]).join('').toLocaleUpperCase();
function actorTone(actor) {
    let h = 0;
    for (const c of String((actor && (actor.id ?? actor.name)) || ''))
        h = (h * 31 + c.charCodeAt(0)) | 0;
    return AV_TONES[Math.abs(h) % AV_TONES.length];
}
const phoneStatus = (st) => (st ? `<span class="phf-st" data-tone="${esc(statusTone(st.id).tone)}">${esc(cardStatusLabel(st.id, st.name))}</span>` : '—');
function phoneWhatHTML(i) {
    if (i.saves) {
        const { lines, elements } = saveLines(i.saves);
        const gist = [...lines.filter((l) => !l.el).map((l) => l.label), ...(elements ? [translate('cost.audit.elements', { n: elements })] : [])].join(', ');
        return `<span class="phf-k">${esc(placeOf(i.saves[0]))}</span><span class="phf-line"><b>${esc(translate('cost.audit.saved'))}</b> · ${esc(translate('cost.audit.edits', { n: i.saves.length }))} ${esc(gist)}</span>`;
    }
    if (i.kind === 'status_changed')
        return `<span class="phf-line">${phoneStatus(i.from_status)}<span class="phf-arr" aria-hidden="true">→</span>${phoneStatus(i.to_status)}</span>`;
    const place = placeOf(i);
    const cost = COST_SUBJECTS.has(i.subject_type);
    if (CARD_ACTIONS[i.kind] && !(cost && i.field)) {
        const action = actionOf(i);
        const after = String(i.new_value ?? '') === String(i.subject_title ?? '') ? '—' : (cost && costSummaryHTML(i.new_value, i.kind)) || value(i.new_value);
        return `<span class="phf-k">${esc(place)}</span><span class="phf-line${action.alarm ? ' alarm' : ''}"><b>${esc(action.label)}</b>${after !== '—' ? ` · ${after}` : ''}</span>`;
    }
    const plain = movableFieldLabel(i) || fieldLabel(i.field, i.subject_type);
    const show = cost ? (v) => costValue(i.field, v) : movableRow(i) ? (v) => movableValue(i.field, v) : value;
    const old = show(i.old_value);
    return `<span class="phf-k">${esc(`${place} · ${plain}`)}</span><span class="phf-line">${old !== '—' ? `<s>${old}</s><span class="phf-arr" aria-hidden="true">→</span>` : ''}<b>${show(i.new_value)}</b></span>`;
}
function phoneEventHTML(i) {
    const head = i.saves ? i.saves[0] : i;
    const name = actorName(head.actor);
    const note = i.return_reason || i.basis;
    return `<div class="phf-ev${i.return_reason ? ' ret' : ''}"><span class="phf-av" data-tone="${actorTone(head.actor)}" aria-hidden="true">${esc(initialsOf(name))}</span>
    <span class="phf-tx"><span class="phf-top"><b title="${esc(name)}">${esc(shortName(name))}</b><time>${esc(timeOf(head.at))}</time></span>
    ${phoneWhatHTML(i)}${note ? `<span class="phf-note">${esc(translate(i.return_reason ? 'cards.returnReason' : 'cards.basis'))}: ${esc(note)}</span>` : ''}</span></div>`;
}
export function phoneHistoryHTML(ctx, { movable = false } = {}) {
    const list = movable ? PHONE_SCOPES_MOVABLE : PHONE_SCOPES;
    const ui = ctx.ui.phHist || (ctx.ui.phHist = { scope: 'all', text: '', pages: 1 });
    if (!list.some(([k]) => k === ui.scope))
        ui.scope = 'all';
    const redraw = () => ctx.render?.();
    const pages = Array.from({ length: ui.pages }, (_, p) => historyOf(ctx.rec.id, redraw, { scope: ui.scope, page: p + 1, size: PHONE_PAGE, text: ui.text }));
    const items = pages.flatMap((p) => p.items);
    const loading = pages.some((p) => p.loading);
    const error = (pages.find((p) => p.error) || {}).error;
    const filtered = ui.scope !== 'all' || !!ui.text.trim();
    let body;
    if (error)
        body = `<div class="phf-empty"><b>${esc(translate('cards.historyError'))}</b><span>${esc(error.message || '')}</span></div>`;
    else if (!items.length && loading)
        body = `<div class="phf-empty" aria-busy="true">${esc(translate('cards.historyLoading'))}</div>`;
    else if (!items.length)
        body = `<div class="phf-empty"><span>${esc(translate(filtered ? 'cards.historyNoMatch' : 'cards.historyEmpty'))}</span>${filtered ? `<button type="button" class="phf-btn" data-phh-reset>${esc(translate('mobile.hist.showAll'))}</button>` : ''}</div>`;
    else {
        const days = [];
        items.forEach((i) => {
            const key = dayKey(i.at);
            const last = days[days.length - 1];
            if (last && last.key === key)
                last.rows.push(i);
            else
                days.push({ key, rows: [i] });
        });
        const more = !loading && items.length < (pages[0].total || 0);
        body = days.map((d) => `<h3 class="phf-day">${esc(d.key)}</h3><div class="phf-grp">${groupSaves(d.rows).map(phoneEventHTML).join('')}</div>`).join('')
            + (more ? `<button type="button" class="phf-btn phf-more" data-phh-more>${esc(translate('mobile.hist.more'))}</button>` : '')
            + (loading ? `<div class="phf-empty" aria-busy="true">${esc(translate('cards.historyLoading'))}</div>` : '');
    }
    return `<div class="phf">
    <div class="phf-segs" role="tablist">${list.map(([k, key]) => `<button type="button" role="tab" aria-selected="${k === ui.scope}" class="${k === ui.scope ? 'on' : ''}" data-phh-scope="${k}">${esc(translate(key))}</button>`).join('')}</div>
    <label class="phf-search"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" data-phh-text enterkeyhint="search" autocomplete="off" placeholder="${esc(translate('cards.auditSearch'))}" value="${esc(ui.text)}"></label>
    ${body}</div>`;
}
export function bindPhoneHistory(ctx, root) {
    const box = root.querySelector('.phf');
    const ui = ctx.ui.phHist;
    if (!box || !ui)
        return;
    const again = (patch) => { Object.assign(ui, { pages: 1 }, patch); ctx.render(); };
    box.querySelectorAll('[data-phh-scope]').forEach((b) => b.onclick = () => { if (b.dataset.phhScope !== ui.scope)
        again({ scope: b.dataset.phhScope }); });
    box.querySelector('[data-phh-more]')?.addEventListener('click', () => { ui.pages += 1; ctx.render(); });
    box.querySelector('[data-phh-reset]')?.addEventListener('click', () => again({ scope: 'all', text: '' }));
    const segs = box.querySelector('.phf-segs');
    if (segs) {
        segs.scrollLeft = ui.segX || 0;
        segs.onscroll = () => { ui.segX = segs.scrollLeft; };
    }
    const input = box.querySelector('[data-phh-text]');
    if (!input)
        return;
    let timer = 0;
    input.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => { if (input.isConnected)
            again({ text: input.value, refocus: true }); }, 350);
    };
    if (ui.refocus) {
        ui.refocus = false;
        input.focus({ preventScroll: true });
        input.setSelectionRange?.(input.value.length, input.value.length);
    }
}
const cardHistory = id => (args, signal) => apiGet(`/cards/${encodeURIComponent(id)}/history?${historyQuery(args)}`, signal ? { signal } : undefined);
function cardDefs(scope) {
    const status = scope === 'status';
    const statusText = ref => ref && cardStatusLabel(ref.id, ref.name);
    return {
        time: { kind: 'date', clock: true, read: i => i.at },
        actor: { kind: 'list', read: i => i.actor?.id },
        place: { kind: 'list', title: translate('pages.section'), read: i => i.kind === 'status_changed' ? translate('cards.card') : placeOf(i) },
        what: { kind: 'list', title: translate('bug.diff.field'), read: item => {
                if (item.kind === 'status_changed')
                    return translate('cards.status');
                if (CARD_ACTIONS[item.kind] && !(COST_SUBJECTS.has(item.subject_type) && item.field))
                    return actionOf(item).label;
                return fieldCaption(item);
            } },
        old: { kind: status ? 'list' : 'text', read: i => i.kind === 'status_changed' ? statusText(i.from_status) : i.old_value },
        new: { kind: status ? 'list' : 'text', read: i => i.kind === 'status_changed' ? statusText(i.to_status) : i.new_value },
    };
}
export function bindCardFilters(box, id, scope, f, change) {
    const state = historyOf(id, null, { ...f, scope });
    bindAuditTools(box, {
        key: WIDTHS_KEY(scope), columns: HIST_COLUMNS, state, defs: cardDefs(scope),
        opts: { ...f, where: scopeWhere(scope, f.itemId, f.itemKind) }, fetchPage: cardHistory(id),
        actor: actorName, redraw: () => change(f.fields),
    });
    bindAuditFields(box, HIST_COLUMNS, cardDefs(scope), actorsFor(id, scope), f.fields, { where: scopeWhere(scope, f.itemId, f.itemKind), text: f.text }, cardHistory(id), change);
}
