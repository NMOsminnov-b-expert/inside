import { __css } from '../../env.js';
import { bindTableFilters, connectRail, railHTML, fieldConditions, filterRows, matchesFields, withoutField, hasFields } from '../../kernel/tableFilters.js';
await __css(new URL('../../kernel/module.css', import.meta.url).href);
import { esc } from '../../kernel/dom.js';
import { chipHTML } from '../../kernel/chip.js';
import { instIconHTML } from '../../kernel/typeIcons.js';
import { openLayer } from '../../kernel/layers.js';
import { actionSheet, openModal, confirmDialog } from '../../kernel/dialog.js';
import { withFocus } from '../../kernel/keepFocus.js';
import { skinSelects } from '../../kernel/selectSkin.js';
import { createTreePane } from '../../kernel/treePane.js';
import { lifecycleScaleHTML, bindLifecycle } from '../../kernel/lifecycleBar.js';
import { installDropTargets } from '../../kernel/dropTargets.js';
import { apiGet, apiPost, apiPut, apiPatch, apiDelete, apiDownload, apiPostText, parseCsv, listQuery } from '../../kernel/api.js';
import { openExportDialog, csvSample } from '../../kernel/exportDialog.js';
import { diffOps, withVersion, isStaleRecord, staleNotice } from '../../kernel/recordVersion.js';
import { showFailure, reportLoadFailure } from '../../kernel/failure.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { loadBatch } from '../../kernel/dictionaries.js';
import { acceptFor, formatsLabel, isAllowedDocFile, isPdfOnlyKind, kindTakesFiles, createDocument, attachFile, patchDocument } from '../../kernel/documentsApi.js';
import { formatBadgeHTML } from '../../kernel/officeView.js';
import { isUploadTooLarge, MAX_UPLOAD_MB, serverFileOf } from '../../kernel/fileUpload.js';
import { nameFromFile, freeName, takenNames } from '../../kernel/documentName.js';
import { isoToRu, ruToIso, dateFieldHTML } from '../../kernel/dateField.js';
import { fmtDateTime } from '../../kernel/fmt.js';
import { bindMentions, highlightMentions, noteMentionIds, rememberUsers } from '../../kernel/mentions.js';
import { institutionFieldHTML, bindInstitutionField, ensureInstitutions } from '../../kernel/institutionPicker.js';
import { getNode as dictNode, createNode as createInstitution, updateNode as updateInstitution, ensureStaffSources, staffUsers, } from '../../kernel/institutions.js';
import { ensureLocation, regions as locRegions, districts as locDistricts, cities as locCities } from '../../kernel/location.js';
import { setCrumbs, setActiveNav, toggleDrawer } from '../../shell/shellStore.js';
import { formatPhone, displayPhone, phoneValid, emailValid } from '../../kernel/contacts.js';
import { msDropBodyHTML } from '../../kernel/multiSelect.js';
import { tableLayout, layoutColumns, layoutBoxAttrs, layoutColGroupHTML, bindTableLayout } from '../../kernel/columns.js';
import { pagerHTML, headHTML as tableHeadHTML, rowsHTML as tableRowsHTML, gridHeadHTML, countHTML, bindListControls, loadPageSize, savePageSize, orderByOf, PAGE_SIZES, } from '../../kernel/dataTable.js';
import { plural } from '../../kernel/fmt.js';
import { isAdmin, hasRole, session, ROLE_BITS } from '../../kernel/session.js';
import { kindByCode } from '../../kernel/ocKinds.js';
import { MENU_HREF, COD_HREF, go, parse, build } from '../../kernel/router.js';
import { ui as viewerUi, resetViewer, rememberScreen } from '../../modules/civil/data/store.js';
import { bindViewer, bindViewerHotkeys } from '../../modules/civil/parts/viewer/ctrl.js';
import { bindSplitPanes, repaintViewer, viewerHTML, splitWrap } from '../../modules/civil/parts/viewer/shell.js';
import { openDocViewer } from '../../modules/civil/parts/viewer/state.js';
import { auditOf, auditHTML, bindAudit, forgetAudit, resetAuditPage, resetAuditFilter } from '../institutions/audit.js';
import { collectNoteTargets, resolveNoteTarget, revealNoteTarget, noteTargetHTML, noteTargetPath } from '../../kernel/noteTargets.js';
await __css(new URL('../../kernel/noteTargets.css', import.meta.url).href);
import { t as translate, getFormatLocale } from '../../localization/index.js';
import { IMPORT_RESULT } from './mock.js';
import { sections } from './sectionCard.js';
import { foldRows, turnCarets } from '../../kernel/rowFold.js';
import { inventoryTabHTML, bindInventory, inventoryAssetsHTML, bindInventoryAssets, invalidate as invalidateInventory, summaryOf as inventorySummary, tx as invTx } from './inventory.js';
import { importSectionHTML, bindImport } from './inventoryImport.js';
import { nodeSummaryHTML, bindNodeSummary, ownerDocsHTML, hasUnknownOwners, bindOwnerDocs } from './inventoryNode.js';
import { leafCount, nodeLevel } from './inventoryModel.js';
import { reportHeader } from './reportHeader.js';
import { builderHTML, myReportsHTML, bindBuilder, builderCrumb, openBuilder, openMyReports } from './builder.js';
const STATUSES = [
    { id: 34001, code: 'created', name: 'Создана', tone: 'blue', ring: true },
    { id: 34002, code: 'assigned', name: 'Назначена', tone: 'slate' },
    { id: 34003, code: 'collecting', name: 'Сбор документов', tone: 'amber', ring: true },
    { id: 34005, code: 'collected', name: 'Документы собраны', tone: 'green', ring: true },
    { id: 34006, code: 'oc', name: 'Создана карточка ОЦ', tone: 'teal' },
];
const DOC_TYPES = [
    { code: 'act', kindId: 14002, name: 'Гос. акт', required: 'estate' },
    { code: 'tpEstate', kindId: 14000, name: 'Техпаспорт (недвижимость)', required: 'estate' },
    { code: 'tpVehicle', kindId: 14016, name: 'Техпаспорт (ТС)', required: 'vehicle' },
    { code: 'pud', kindId: 14001, name: 'ПУД' },
    { code: 'inventory', kindId: 14010, name: 'Опись' },
    { code: 'register', kindId: 14021, name: 'Реестр' },
    { code: 'letters', kindId: 14022, name: 'Письма от учреждений' },
];
const OC_KINDS = {
    estate: [[13001, 'Жилое здание (дом)'], [13002, 'Жилое здание (квартира)'], [13000, 'Гражданское здание'], [13004, 'Производственное строение'], [13003, 'Земельный участок']],
    movable: [[13005, 'Механизмы и оборудование'], [13006, 'Транспортные средства']],
};
const MOVABLE_TYPES = new Set(OC_KINDS.movable.map(([id]) => id));
const OC_SHOWN = 3;
const OC_PAGE_KEY = 'inside.cod.ocCards.pageSize';
const ocTypeOptions = (kind, value) => OC_KINDS[kind].filter(([id]) => id !== 13005).map(([id, name]) => `<option value="${id}" ${id === value ? 'selected' : ''}>${esc(name)}</option>`).join('');
const statusOf = (code) => STATUSES.find((s) => s.code === code) || STATUSES[0];
const statusById = (id) => STATUSES.find((s) => s.id === Number(id)) || STATUSES[0];
const docType = (code) => DOC_TYPES.find((d) => d.code === code);
const formatRefusal = (f, code) => {
    const dt = docType(code);
    if (!dt || isAllowedDocFile(f, dt.kindId, dt.name))
        return '';
    return `${f.name}: для типа «${dt.name}» принимаются только ${formatsLabel(dt.kindId, dt.name)}`;
};
const typeRefuses = (code, files) => {
    const dt = docType(code);
    return !!dt && !kindTakesFiles(dt.kindId, dt.name, files);
};
const typeOption = (dt, value, files, note) => {
    const off = typeRefuses(dt.code, files);
    return `<option value="${dt.code}" ${dt.code === value && !off ? 'selected' : ''}${off ? ` disabled title="${esc(note)}"` : ''}>${esc(dt.name)}${off ? ' — ' + esc(translate('attach.pdfOnlyKind')) : ''}</option>`;
};
const docTypeByKind = (kindId) => DOC_TYPES.find((d) => d.kindId === Number(kindId)) || null;
const today = () => new Date().toLocaleDateString('ru-RU');
const regionShort = (r) => String(r || '').split(' · ')[0].replace(' область', '');
const ref = (x) => (x ? x.name : null);
function bindPhone(el) {
    if (!el)
        return;
    el.value = formatPhone(el.value) || el.value;
    el.oninput = () => { el.value = formatPhone(el.value); };
}
const SIZE_KEY = 'inside.cod.pageSize';
const state = {
    subs: { key: null, page: 1 },
    view: 'list', selected: null, tab: 'general', vctx: null,
    f: { q: '', status: '', operator: '', region: '', conf: false, inactive: false, mine: false, overdue: false, ready: false, continues: false },
    rep: { region: '', operator: '', level: '', conf: false, pick: null },
    brSort: null, brStatus: '', brOpen: new Set(), brList: null, brPage: 1,
    hiOpen: new Set(), hiEdit: null,
    form: null,
    imported: false,
    filtOpen: false,
    repOpen: new Set(), brInit: false,
    hi: { q: '', status: '', page: 1, sort: { key: 'institution/name', dir: 'asc' } },
    size: loadPageSize(SIZE_KEY),
};
const resetFilters = () => Object.keys(state.f).forEach((k) => { state.f[k] = typeof state.f[k] === 'boolean' ? false : ''; });
const data = {
    tree: null, treeError: null, treeLoading: false,
    byKey: new Map(), kids: new Map(), roots: [],
    views: new Map(),
    codes: [],
    props: [],
};
let repaint = () => { };
function treeItem(i) {
    return {
        key: i.key, parentKey: i.parent_key || null, kind: i.kind, instId: i.institution_id, nodeId: i.node_id || null,
        name: i.name || '', region: ref(i.region) || '', status: statusById(i.status_id).code,
        confidential: !!i.confidential, inactive: !!i.inactive, ready: !!i.required_ready,
        flags: { continues: !!i.collect_continues, overdue: !!i.overdue },
        operator: ref(i.operator), operatorId: i.operator ? i.operator.id : null, end: isoToRu(i.work_end),
        regionId: i.region ? i.region.id : null,
        code: String(i.code ?? i.data?.code ?? ''), codeLevel: +(i.code_level ?? i.data?.code_level ?? 0) || null,
    };
}
function indexTree(items) {
    data.tree = items;
    data.byKey = new Map(items.map((n) => [n.key, n]));
    data.kids = new Map();
    data.roots = [];
    items.forEach((n) => {
        if (!n.parentKey || !data.byKey.has(n.parentKey)) {
            data.roots.push(n);
            return;
        }
        if (!data.kids.has(n.parentKey))
            data.kids.set(n.parentKey, []);
        data.kids.get(n.parentKey).push(n);
    });
}
function loadTree() {
    if (data.treeLoading)
        return;
    data.treeLoading = true;
    data.treeError = null;
    apiGet('/cod/tree')
        .then((body) => indexTree((body.items || []).map(treeItem)))
        .catch((e) => { data.treeError = e; })
        .finally(() => { data.treeLoading = false; repaint(); });
}
const nodes = () => data.tree || [];
const byKey = (key) => data.byKey.get(String(key)) || null;
const kidsOf = (key) => data.kids.get(key) || [];
const pathOf = (key) => { const out = []; for (let p = byKey(key); p; p = byKey(p.parentKey))
    out.unshift(p); return out; };
function cardOf(v, key) {
    const objName = v.kind === 'obj' ? (v.object_name || '') : '';
    return {
        key, id: v.id || null, version: v.version || null, kind: v.kind, instId: v.institution.id, institution: v.institution, superior: v.superior || null,
        name: v.kind === 'obj' ? objName : v.institution.name,
        region: ref(v.region) || '', status: statusById(v.status && v.status.id).code,
        confidential: !!v.confidential, inactive: !!v.inactive,
        flags: { continues: !!v.collect_continues, overdue: !!v.overdue },
        operator: ref(v.operator), operatorId: v.operator ? v.operator.id : null,
        start: isoToRu(v.work_start), end: isoToRu(v.work_end),
        assignedBy: ref(v.assigned_by), assignedAt: isoToRu(v.assigned_at),
        property: ref(v.property) || '', propertyId: v.property ? v.property.id : null,
        allowed: (v.allowed || []).map((u) => ({ id: u.id, name: u.name })),
        problem: v.problem || '', problemBy: ref(v.problem_by) || '', problemAt: v.problem_at || null,
        awaiting: !!v.awaiting_reply, awaitingSince: v.awaiting_since || null, awaitingBy: ref(v.awaiting_by) || '',
        author: ref(v.author) || '', created: v.created || null,
        assets: (v.assets || []).map((a) => ({
            code: String(a.code.id), name: a.code.name, unit: a.unit, land: !!a.land,
            tz: a.tz, declared: a.declared, inventory: a.inventory, docs: a.docs,
            units: { declared: a.units_declared, inventory: a.units_inventory, docs: a.units_docs },
        })),
        docs: (v.documents || []).map((d) => {
            const t = docTypeByKind(d.kind && d.kind.id);
            return { id: d.id, type: t ? t.code : '', kindName: ref(d.kind) || '', name: d.name, fileName: d.file_name || '', date: isoToRu(d.created), who: ref(d.author) || '', oc: d.card_id || null };
        }),
        cards: v.cards || [],
        cardsTotal: v.cards_total ?? (v.cards || []).length,
        requiredSet: v.required_set || null,
        transitions: v.transitions || [],
    };
}
function entryOf(key) {
    let e = data.views.get(key);
    if (!e) {
        e = { view: null, card: null, loading: false, error: null, contact: undefined, notes: null, vdocs: new Map() };
        data.views.set(key, e);
    }
    return e;
}
function applyView(key, v) {
    const e = entryOf(key);
    forgetReports();
    if (v.id)
        forgetAudit(`/cod/nodes/${v.id}`);
    e.view = v;
    e.card = cardOf(v, key);
    const t = byKey(key);
    if (t) {
        Object.assign(t, {
            nodeId: e.card.id, status: e.card.status, confidential: e.card.confidential, inactive: e.card.inactive,
            ready: !!e.card.requiredSet, flags: { ...e.card.flags }, operator: e.card.operator, operatorId: e.card.operatorId, end: e.card.end,
        });
        if (e.card.kind === 'obj')
            t.name = e.card.name;
    }
    return e;
}
function loadView(key, force = false) {
    const e = entryOf(key);
    if (!force && e.view && !e.loading) {
        loadSide(key);
        return e;
    }
    if (e.loading || (!force && e.error))
        return e;
    e.loading = true;
    e.error = null;
    const url = key[0] === 'o' ? `/cod/nodes/${key.slice(1)}` : `/cod/institutions/${key.slice(1)}`;
    apiGet(url)
        .then((v) => { applyView(key, v); loadSide(key); })
        .catch((err) => { e.error = err; })
        .finally(() => { e.loading = false; repaint(); });
    return e;
}
function loadSide(key) {
    const e = entryOf(key);
    const c = e.card;
    if (c.kind !== 'obj' && e.contact === undefined) {
        e.contact = null;
        apiGet(`/institutions/${c.instId}/contacts`)
            .then((body) => {
            const own = (body.items || []).find((x) => x.institution && x.institution.id === c.instId);
            e.contact = own ? { id: own.id, version: own.version || null, name: own.name || '', position: own.position || '', phone: own.phone || '', email: own.email || '' } : null;
        })
            .catch((err) => reportLoadFailure('контакты учреждения', err))
            .finally(repaint);
    }
    if (e.notes === null) {
        if (!c.id) {
            e.notes = [];
            return;
        }
        e.notes = [];
        apiGet(`/cod/nodes/${c.id}/notes`)
            .then((body) => { e.notes = (body.items || []).map(noteOf); })
            .catch((err) => reportLoadFailure('заметки', err))
            .finally(repaint);
    }
}
function noteOf(x) {
    const t = x.target || (x.data && x.data.target) || null;
    const mentions = x.mentions || [];
    rememberUsers(mentions);
    return {
        id: x.id, who: ref(x.author) || '', at: fmtDateTime(x.created), text: x.text, mentions,
        target: t && t.block ? { block: t.block, field: t.field || null, blockLabel: t.block_label || t.block, fieldLabel: t.field_label || t.field || null } : null,
    };
}
export async function fetchCodMentionable(nodeId, query) {
    const q = String(query || '').trim();
    const body = await apiGet(`/cod/nodes/${encodeURIComponent(nodeId)}/notes/mentionable?${listQuery({
        filter: q ? `contains(tolower(name),'${odataText(q)}') or contains(tolower(login),'${odataText(q)}')` : '',
        top: 50,
    })}`);
    return ((body && body.items) || []).map((u) => ({
        id: Number(u.id), name: u.name, login: u.login || '', position: u.position || null,
    }));
}
async function ensureNodeId(key) {
    const e = entryOf(key);
    if (e.card && e.card.id)
        return e.card.id;
    const t = byKey(key);
    if (t && t.nodeId)
        return t.nodeId;
    const instId = e.card ? e.card.instId : t.instId;
    const v = await apiPost(`/cod/institutions/${instId}/node`, {});
    applyView(key, v);
    return v.id;
}
function loadDictionaries() {
    loadBatch(['AccountCode', 'PropertyForm'])
        .then((res) => {
        data.codes = (((res && res.AccountCode) || {}).values || []).map((v) => {
            const land = v.land != null ? !!v.land : /^314/.test(v.name);
            return { id: String(v.id), name: v.name, land, unit: v.unit || (land ? 'га' : 'ед') };
        });
        data.props = (((res && res.PropertyForm) || {}).values || []).map((v) => ({ id: v.id, name: v.name }));
    })
        .catch((err) => reportLoadFailure('коды учёта и форма имущества', err))
        .finally(repaint);
}
const operatorUsers = () => staffUsers().filter((u) => (u.mask & ROLE_BITS.cod) !== 0);
const allowUsers = () => staffUsers().filter((u) => (u.mask & (ROLE_BITS.cod | ROLE_BITS.admin)) !== 0);
const userIdByName = (name) => { const u = staffUsers().find((x) => x.name === name); return u ? u.id : null; };
const statusChip = (n) => {
    const s = statusOf(n.status);
    return chipHTML(s.name, { tone: s.tone, ring: s.ring, dot: true });
};
const freeDocs = (c, code) => c.docs.filter((d) => d.type === code && !d.oc);
const readyOf = (n) => (n.requiredSet !== undefined ? !!n.requiredSet : n.ready);
function flagChips(n) {
    return [
        n.confidential ? chipHTML('Конфиденциальное', { tone: 'rose' }) : '',
        n.inactive ? chipHTML('Не активное', { tone: 'blue' }) : '',
        readyOf(n) && n.status !== 'oc' ? chipHTML('Обязательные документы собраны', { tone: 'green', ring: true, dot: true }) : '',
        n.flags.continues ? `<span class="cod-continues-chip">${chipHTML('Сбор документов продолжается', { tone: 'amber' })}</span>` : '',
        n.flags.overdue ? chipHTML('Просрочено', { tone: 'rose', ring: true, dot: true }) : '',
        n.awaiting ? chipHTML(awaitLabel(n), { tone: 'amber', ring: true }) : '',
    ].join('');
}
const awaitLabel = (n) => (n.awaitingSince ? translate('pages.cod.card.awaiting.markOn', { date: isoToRu(n.awaitingSince) }) : translate('pages.cod.card.awaiting.mark'));
const awaitAllowed = (n) => n.status === 'assigned' || n.status === 'collecting' || !!n.flags.continues;
function awaitMarkHTML(n) {
    if (!n.awaiting && !awaitAllowed(n))
        return '';
    const short = n.awaiting
        ? translate('pages.cod.card.awaiting.pillOn', { date: n.awaitingSince ? ddmm(n.awaitingSince) : '' })
        : translate('pages.cod.card.awaiting.pillOff');
    return `<button type="button" class="cod-await-mark${n.awaiting ? ' on' : ''}" data-cod-await-mark aria-pressed="${n.awaiting}" title="${esc(awaitLabel(n))}">${esc(short)}</button>`;
}
function codModel(c) {
    const line = ['created', 'assigned', 'collecting', 'collected', 'oc'].map((id) => ({ id, label: statusOf(id).name }));
    const st = c.status;
    const transitions = c.transitions.map((t) => ({
        id: statusById(t.to).code, roleAllowed: true, allowed: !!t.allowed, blockers: t.allowed ? [] : [t.blocker].filter(Boolean),
    })).filter((m) => m.id !== st || m.id === 'oc');
    return {
        line, forks: [], current: st, transitions: canEditAssets() ? transitions : [], attr: (id) => `data-cod-move="${esc(id)}"`,
        tone: statusOf(st).tone, key: 'codLc', openKey: 'inside.cod.lifecycle.open', caption: 'Сбор документов',
        stepExtra: (id) => (id === 'collecting' ? awaitMarkHTML(c) : ''),
    };
}
const field = (label, value, wide = false) => `<label class="ifield${wide ? ' wide' : ''}" data-note-field="f-${esc(label)}" data-note-label="${esc(label)}"><span>${esc(label)}<span data-note-anchor></span></span><input class="input" readonly value="${esc(value == null || value === '' ? '—' : value)}"></label>`;
const NO_OPERATOR = translate('pages.cod.rep.noOperator');
const NO_REGION = translate('pages.cod.rep.noRegion');
const BY_REGION_KEY = 'inside.cod.byRegion';
let byRegion = (() => { try {
    return localStorage.getItem(BY_REGION_KEY) === '1';
}
catch {
    return false;
} })();
const SLICES_KEY = 'inside.cod.slices';
let slicesOpen = (() => { try {
    return localStorage.getItem(SLICES_KEY) !== '0';
}
catch {
    return true;
} })();
const ICON_REGION = '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M1.5 3.2h3.2l1 1.1h4.8v5.5h-9z" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>';
const ICON_TREE = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="1.8" width="5" height="3.4" rx=".8"/><path d="M8 5.2v2.3M3.6 10V7.5h8.8V10"/><rect x="1.6" y="10" width="4" height="3.4" rx=".8"/><rect x="10.4" y="10" width="4" height="3.4" rx=".8"/></svg>';
const ICON_REGIONS = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 14s4.5-4.2 4.5-7.6A4.5 4.5 0 0 0 3.5 6.4C3.5 9.8 8 14 8 14z"/><circle cx="8" cy="6.4" r="1.6"/></svg>';
function instLevels(items) {
    const byK = new Map(items.map((n) => [n.key, n]));
    const levels = [];
    items.filter((n) => n.kind !== 'obj' && n.instId !== 9999).forEach((n) => {
        let d = 0;
        for (let p = byK.get(n.parentKey); p; p = byK.get(p.parentKey))
            d += 1;
        levels[d] = (levels[d] || 0) + 1;
    });
    return Array.from(levels, (v) => v || 0);
}
const treeCounts = () => {
    if (!data.tree)
        return {};
    const lv = instLevels(data.tree);
    const fmt = (v) => v.toLocaleString(getFormatLocale());
    const tx = (k, p) => translate(`pages.cod.tree.count.${k}`, p);
    const heads = lv[0] || 0;
    const subs = lv.reduce((a, v) => a + v, 0) - heads;
    const countTitle = tx('hint', { n: fmt(heads + subs) });
    return { count: fmt(heads), countTitle,
        headExtra: `<span class="tpane-title tpane-subs">${esc(tx('subs'))}</span><b class="tpane-num" title="${esc(countTitle)}">${fmt(subs)}</b>` };
};
const treeViewSwitch = () => `<span class="vsw cod-tree-view" role="group" aria-label="Вид дерева">${[[false, 'Дерево', ICON_TREE], [true, 'По областям', ICON_REGIONS]].map(([v, l, i]) => `<button type="button" class="vsw-btn${byRegion === v ? ' on' : ''}" data-cod-by-region="${v ? 1 : 0}" aria-pressed="${byRegion === v}" title="${l}" aria-label="${l}">${i}</button>`).join('')}</span>`;
function regionFolders(roots) {
    const by = new Map();
    roots.forEach((r) => { const k = regionShort(r.region) || NO_REGION; if (!by.has(k))
        by.set(k, []); by.get(k).push(r); });
    return [...by.entries()].sort(([a], [b]) => (a === NO_REGION) - (b === NO_REGION) || a.localeCompare(b, 'ru')).map(([name, list]) => {
        const kids = list.map(treeNode).filter(Boolean);
        if (!kids.length)
            return null;
        const count = list.reduce((a, r) => a + (r.kind === 'obj' ? 0 : leafCount(r.key, kidsOf, leafMemo) || 1), 0);
        return { id: `region:${name}`, label: name, open: filtering(), title: name, cls: 'cod-region',
            icon: `<span class="itree-ico">${ICON_REGION}</span><span class="cod-num"></span>`, count, countTitle: invTx('tree.leafHint'), children: () => kids };
    }).filter(Boolean);
}
const sel = (attr, list, value = '', empty = '') => `<select class="select" ${attr}>${empty ? `<option value="">${esc(empty)}</option>` : ''}${list.map((v) => `<option ${v === value ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
const num = (v) => (v == null || v === '' ? '<span class="muted">—</span>' : esc(Number(v).toLocaleString('ru-RU')));
const pane = createTreePane({
    key: 'cod', title: () => translate('pages.cod.tree.count.title'), search: 'Поиск учреждения или объекта',
    width: 340, min: 260, reserve: 560,
    collapsedDefault: typeof matchMedia === 'function' && matchMedia('(max-width:1100px)').matches,
});
function matches(n) {
    const f = state.f;
    if (f.q) {
        const q = f.q.trim().toLowerCase();
        if (!n.name.toLowerCase().includes(q) && !(n.code && n.code.startsWith(q)))
            return false;
    }
    if (f.status && n.status !== f.status)
        return false;
    if (f.operator && (n.operator || NO_OPERATOR) !== f.operator)
        return false;
    if (f.region && (regionShort(n.region) || NO_REGION) !== f.region)
        return false;
    if (f.conf && !n.confidential)
        return false;
    if (f.inactive && !n.inactive)
        return false;
    if (f.mine && n.operatorId !== session.state.userId)
        return false;
    if (f.overdue && !n.flags.overdue)
        return false;
    if (f.ready && !(n.ready && n.status !== 'oc'))
        return false;
    if (f.continues && !n.flags.continues)
        return false;
    return true;
}
const filtering = () => Object.values(state.f).some(Boolean);
let branchMemo = new Map();
let leafMemo = new Map();
function branchMatches(n) {
    if (!filtering())
        return true;
    if (!branchMemo.has(n.key))
        branchMemo.set(n.key, matches(n) || kidsOf(n.key).some(branchMatches));
    return branchMemo.get(n.key);
}
const ICON_OBJ = '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 10.4V4.6L6 2l4 2.6v5.8zM4.8 10.4V7.4h2.4v3" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>';
function instIcon(n, kids) {
    const parent = byKey(n.parentKey);
    if (parent && parent.kind !== 'obj' && parent.name.trim().toLowerCase() === n.name.trim().toLowerCase())
        return `<span class="cod-ca" title="${esc(invTx('tree.ca'))}">ЦА</span>`;
    const dept = n.codeLevel === 1 ? ` · ${invTx('node.dept')}` : '';
    if (!parent)
        return instIconHTML(true, esc(invTx(kids.some((k) => k.kind !== 'obj') ? 'tree.head' : 'node.level.inst') + dept));
    return instIconHTML(false, esc(invTx('tree.sub') + dept));
}
function treeNode(n) {
    if (!branchMatches(n))
        return null;
    const kids = kidsOf(n.key);
    const st = statusOf(n.status);
    return {
        id: n.key, label: n.name, pick: true, open: filtering(), title: `${n.name} · ${st.name}`,
        cls: [n.flags.continues ? 'cod-continues' : '', n.flags.overdue ? 'cod-overdue' : '', n.inactive ? 'cod-inactive' : ''].join(' '),
        icon: `<span class="itree-ico">${n.kind === 'obj' ? ICON_OBJ : instIcon(n, kids)}</span><span class="cod-num">${n.code ? `<span class="cod-inst-code">${esc(n.code)}</span>` : ''}</span>`,
        mark: `<span class="cod-mk">${n.confidential ? '<i class="cod-lock" title="Конфиденциальное">●</i>' : ''}<i class="cod-dot chip-${st.tone}${st.ring ? ' ring' : ''}" aria-hidden="true"></i></span>${leafCount(n.key, kidsOf, leafMemo) || n.kind === 'obj' ? '' : '<b class="tp-count cod-cnt-none" aria-hidden="true"></b>'}`,
        count: n.kind === 'obj' ? null : (leafCount(n.key, kidsOf, leafMemo) || null),
        countTitle: n.kind === 'obj' ? '' : invTx('tree.leafHint'),
        children: kids.length ? () => kids.map(treeNode).filter(Boolean) : null,
    };
}
function treeEmpty() {
    if (data.treeError)
        return loadErrorHTML(data.treeError, { retryAttr: 'data-cod-tree-retry' });
    if (!data.tree)
        return skeletonHTML({ key: 'cod-tree', cols: 1, rows: 10 });
    return 'Ничего не нашлось. Сбросьте отбор или поиск.';
}
function panelHTML() {
    const f = state.f;
    const all = nodes();
    branchMemo = new Map();
    leafMemo = new Map();
    const me = session.state.userId;
    const pill = (key, label, count) => `<button type="button" class="cod-pill ${f[key] ? 'on' : ''}" data-cod-pill="${key}" aria-pressed="${!!f[key]}">${label}<b>${count}</b></button>`;
    const picked = ['status', 'operator', 'region'].filter((k) => f[k]).length;
    const operators = [...new Set([...operatorUsers().map((u) => u.name), ...all.map((n) => n.operator).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'ru'));
    const regions = [...new Set(all.map((n) => regionShort(n.region)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
    if (all.some((n) => !n.operator))
        operators.push(NO_OPERATOR);
    if (all.some((n) => !regionShort(n.region)))
        regions.push(NO_REGION);
    const pillsOn = ['ready', 'continues', 'overdue', 'mine'].filter((k) => f[k]).length + (byRegion ? 1 : 0);
    const filters = `<details class="cod-filt" data-cod-slices ${slicesOpen || pillsOn ? 'open' : ''}><summary>${esc(translate('pages.cod.slices'))}${pillsOn ? `<b>${pillsOn}</b>` : ''}</summary><div class="cod-pills">
      ${pill('ready', 'Готовы к ОЦ', all.filter((n) => n.ready && n.status !== 'oc').length)}
      ${pill('continues', 'Сбор продолжается', all.filter((n) => n.flags.continues).length)}
      ${pill('overdue', 'Просрочено', all.filter((n) => n.flags.overdue).length)}
      ${pill('mine', 'Мои', all.filter((n) => me != null && n.operatorId === me).length)}
    </div></details>
    <details class="cod-filt" data-cod-filt ${state.filtOpen || picked ? 'open' : ''}><summary>Фильтры${picked ? `<b>${picked}</b>` : ''}${filtering() ? '<span class="cod-filt-reset" data-cod-reset role="button">сбросить</span>' : ''}</summary>
      <div class="cod-pane-sel">
        <select class="select" data-cod-fs="status"><option value="">Статус: все</option>${STATUSES.map((st) => `<option value="${st.code}" ${f.status === st.code ? 'selected' : ''}>${esc(st.name)}</option>`).join('')}</select>
        ${sel('data-cod-fs="operator"', operators, f.operator, 'Оператор ЦОД: все')}
        ${sel('data-cod-fs="region"', regions, f.region, 'Область: все')}
      </div></details>`;
    return pane.html({
        nodes: byRegion ? regionFolders(data.roots) : data.roots.map(treeNode).filter(Boolean),
        selected: state.view === 'card' ? state.selected : null, q: f.q, ...treeCounts(),
        empty: treeEmpty(), filters, foot: '',
        top: `<div class="cod-pane-top">${canEditAssets() ? '<button class="btn btn-primary btn-sm" data-cod-go="new">+ Учреждение</button>' : ''}${treeExportMenu()}${treeViewSwitch()}</div>`,
    });
}
function treeFilter() {
    const f = state.f;
    const regions = f.region ? [...new Set(nodes().filter((n) => n.regionId && regionShort(n.region) === f.region).map((n) => n.regionId))] : [];
    const me = session.state.userId;
    return and(f.q.trim() ? `contains(tolower(name),'${odataText(f.q)}')` : '', f.status ? `status_id eq ${statusOf(f.status).id}` : '', f.operator === NO_OPERATOR ? 'operator/id eq null' : f.operator ? `operator/name eq '${String(f.operator).replace(/'/g, "''")}'` : '', f.region === NO_REGION ? 'region/id eq null' : f.region ? (regions.length ? `region/id in (${regions.join(',')})` : 'id eq -1') : '', f.conf ? 'confidential eq true' : '', f.inactive ? 'inactive eq true' : '', f.mine ? `operator/id eq ${me ?? -1}` : '', f.overdue ? 'overdue eq true' : '', f.ready ? `required_ready eq true and status_id ne ${statusOf('oc').id}` : '', f.continues ? 'collect_continues eq true' : '');
}
function treeFilterCaption() {
    const f = state.f;
    const tx = (k) => translate(`pages.cod.tree.export.${k}`);
    const parts = [
        f.q.trim() ? `«${f.q.trim()}»` : '', f.status ? statusOf(f.status).name : '', f.operator, f.region,
        f.conf ? tx('flag.confidential') : '', f.inactive ? tx('flag.inactive') : '', f.mine ? tx('flag.mine') : '',
        f.overdue ? tx('flag.overdue') : '', f.ready ? tx('flag.ready') : '', f.continues ? tx('flag.continues') : '',
    ].filter(Boolean);
    return parts.length ? `${tx('filter')}: ${parts.join(', ')}` : '';
}
const TREE_EXPORT_COLS = [
    ['name', 'col.name'], ['level', 'col.level'], ['superior', 'col.superior'], ['region', null, 'pages.cod.export.col.region'],
    ['operator', null, 'pages.cod.export.col.operator'], ['assigned_by', 'col.assignedBy'], ['work_start', 'col.workStart'],
    ['work_end', 'col.workEnd'], ['status', 'col.status'], ['flags', 'col.flags'], ['docs', 'col.docs'], ['cards', 'col.cards'],
    ['contact_name', 'col.contactName'], ['contact_phone', 'col.contactPhone'], ['contact_email', 'col.contactEmail'],
    ['problem', null, 'pages.cod.export.col.problem'],
];
const treeExportMenu = () => `<button type="button" class="btn btn-ghost btn-sm" data-cod-tree-export aria-haspopup="dialog">${esc(translate('pages.exp.button'))}</button>`;
function exportTree(anchor, toast) {
    const tx = (k) => translate(`pages.cod.tree.export.${k}`);
    const labels = Object.fromEntries(STATUSES.map((st) => [`status:${st.id}`, st.name]));
    ['inst', 'sub', 'obj'].forEach((k) => { labels[`kind:${k}`] = tx(`kind.${k}`); });
    ['overdue', 'continues', 'confidential', 'inactive'].forEach((k) => { labels[`flag:${k}`] = tx(`flag.${k}`); });
    const caption = treeFilterCaption();
    const filter = treeFilter();
    const path = `/cod/tree/export?${listQuery({ filter: filter || undefined })}`;
    const title = caption ? `${tx('title')} · ${caption}` : tx('title');
    const columns = TREE_EXPORT_COLS.map(([key, own, shared]) => ({ key, label: translate(shared || `pages.cod.tree.export.${own}`) }));
    openExportDialog({
        anchor, storeKey: 'cod.tree', title, columns, screen: columns.map((c) => c.key), order: false,
        counts: { all: null }, context: caption ? [caption] : [],
        text: (key, row) => row[key], loadSample: () => csvSample(apiPostText, parseCsv, path, { title, labels }, columns),
        onExport: async (req) => {
            try {
                const { rows } = await apiDownload(path, { format: req.format, title, columns: req.columns, labels, pdf: req.pdf });
                toast(`${translate('pages.rows.exported')} ${rows ?? ''}`, 'ok');
                return rows;
            }
            catch (e) {
                showFailure(e, { toast, title: translate('pages.export.failed') });
                throw e;
            }
        },
    });
}
function overviewHTML() {
    const top = nodes().filter((n) => n.kind !== 'obj');
    const count = (f) => top.filter(f).length;
    const tiles = [['', 'Всего', top.length, 'slate'], ...STATUSES.map((st) => [st.code, st.name, count((n) => n.status === st.code && !n.inactive), st.tone]),
        ['inactive', 'Не активные', count((n) => n.inactive), 'blue'], ['overdue', 'Просрочено', count((n) => n.flags.overdue), 'rose']];
    const f = state.f;
    const on = (code) => (code === 'inactive' ? f.inactive : code === 'overdue' ? f.overdue : code ? f.status === code : false);
    return `<div class="imain cod-main">
    <div class="ihead plate" data-edge="blue"><div class="ihead-main"><div class="ititle"><h2>Учреждения</h2><span class="muted">${data.tree ? top.length : '…'}</span></div>
      <div class="imeta">Выберите учреждение, подведомственное или объект в дереве слева.</div></div>
      <div class="ihead-actions"><button class="btn btn-ghost btn-sm" data-cod-go="report">Отчёты</button>${canEditAssets() ? '<button class="btn btn-primary btn-sm" data-cod-go="new">+ Создать учреждение</button>' : ''}</div></div>
    <div class="cod-tiles">${tiles.map(([code, label, v, tone]) => `<button type="button" class="cod-tile cod-tile-${tone} ${on(code) ? 'on' : ''}" data-cod-tile="${code}"><b>${v}</b><span>${esc(label)}</span></button>`).join('')}</div>
    <div class="iempty big"><b>Сбор документов по учреждениям</b><span>У каждого учреждения, подведомственного и объекта свой статус, документы и признаки. Когда обязательные документы собраны, из карточки создаётся карточка ОЦ.</span></div>
  </div>`;
}
function ocList(e) {
    return e.card.cards.map((x) => ({ id: x.eni || String(x.id), cardId: x.id, typeId: x.type ? x.type.id : null, kind: ref(x.type) || '', at: isoToRu(x.created), status: ref(x.status) || '' }));
}
function pathNavHTML(up) {
    if (!up.length)
        return '';
    const link = (p) => `<button type="button" class="cod-path-link" data-cod-node="${esc(p.key)}" title="${esc(p.name)}">${instIconHTML(!!kidsOf(p.key).some((k) => k.kind !== 'obj'))}<span class="ell">${esc(p.name)}</span></button>`;
    const sep = '<svg class="cod-path-sep" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5"/></svg>';
    const fold = up.length > 3;
    const items = up.map((p, i) => `<li${fold && i > 0 && i < up.length - 1 ? ' class="cod-path-mid"' : ''}>${i ? sep : ''}${link(p)}</li>`);
    if (fold)
        items.splice(1, 0, `<li class="cod-path-more">${sep}<button type="button" class="cod-path-link" data-cod-path-more title="${esc(cs('head.pathMore', { n: up.length - 2 }))}">…</button></li>`);
    return `<nav class="cod-path" aria-label="${esc(translate('shell.crumbs'))}"><ol>${items.join('')}</ol></nav>`;
}
function headHTML(e) {
    const n = e.card;
    const path = pathOf(n.key);
    const kids = kidsOf(n.key);
    const oc = ocList(e);
    const where = n.kind === 'obj'
        ? (path.length > 1 ? 'объект' : `${esc(n.institution.name)} → объект`)
        : [esc(regionShort(n.region)), esc(n.property.toLowerCase()),
            kids.length ? `подведомственных ${kids.length}, собрано ${kids.filter((k) => ['collected', 'oc'].includes(k.status)).length}` : '',
        ].filter(Boolean).join(' · ');
    const c = e.contact;
    const hd = (k, p) => esc(cs(`head.${k}`, p));
    const op = n.operator
        ? `<b>${esc(n.operator)}</b><span class="cod-fact-sep">·</span><b class="${n.flags.overdue ? 'cod-late' : ''}">${esc(n.start)} – ${esc(n.end)}</b>`
        : n.inactive ? '<span>Не активное — оператор не назначается</span>' : '<span class="cod-late">Оператор ЦОД не назначен</span>';
    const busy = e.loading ? 'disabled' : '';
    const block = deleteBlock(e);
    const del = isAdmin()
        ? `<div class="dd-sep" role="separator"></div><button role="menuitem" class="dd-danger" data-cod-delete ${block ? `aria-disabled="true" title="${esc(block)}"` : ''}>${hd('delete')}</button>`
        : '';
    const write = canEditAssets();
    const menu = [
        ...oc.slice(0, OC_SHOWN).map((x, i) => `<button role="menuitem" data-cod-goto-oc="${i}">${esc(cs('head.gotoOc', { id: x.id }))}</button>`),
        e.card.cardsTotal > OC_SHOWN ? `<button role="menuitem" data-cod-all-oc>${esc(cs('head.allOc', { n: e.card.cardsTotal.toLocaleString(getFormatLocale()) }))}</button>` : '',
        write ? `<button role="menuitem" data-cod-assign ${busy}>${esc(cs('assign.button'))}</button>` : '',
        write && n.kind === 'inst' ? `<button role="menuitem" data-cod-add="sub">${hd('addSub')}</button>` : '',
        write && n.kind === 'sub' ? `<button role="menuitem" data-cod-add="obj">${hd('addObj')}</button>` : '',
        write ? `<button role="menuitem" data-cod-upload>${hd('addDoc')}</button>` : '',
    ].join('') + del;
    return `<div class="ihead plate cod-head" data-edge="${n.confidential ? 'rose' : 'blue'}">
    <div class="ihead-main">
      ${pathNavHTML(path.slice(0, -1))}
      <div class="ititle"><h2>${esc(n.name)}</h2><span class="cod-head-chips">${statusChip(n)}${flagChips(n)}</span></div>
      <div class="imeta cod-where">${where}</div>
      <dl class="cod-facts">
        <dt>${hd('operator')}</dt><dd>${op}</dd>
        ${c ? `<dt>${hd('contact')}</dt><dd><b>${esc(c.name)}</b><span class="cod-fact-sep">·</span><b>${esc(displayPhone(c.phone))}</b></dd>` : ''}
      </dl>
    </div>
    <div class="ihead-actions">
      ${write ? `<button class="btn btn-primary btn-sm" data-cod-edit ${busy}>${hd('edit')}</button>` : ''}
      ${menu ? `<div class="dd cod-kebab"><button class="btn btn-ghost btn-sm cod-kebab-btn" data-dd-toggle aria-haspopup="menu" aria-expanded="false" aria-label="${hd('more')}" title="${hd('more')}">⋯</button><div class="dd-menu" role="menu">${menu}</div></div>` : ''}
    </div>
  </div>`;
}
function deleteBlock(e) {
    const n = e.card;
    const kids = kidsOf(n.key).length;
    const cards = (n.cards || []).length;
    const docs = (n.docs || []).length;
    if (kids)
        return cs('head.blockKids', { n: kids });
    if (cards)
        return cs('head.blockCards', { n: cards });
    if (docs)
        return cs('head.blockDocs', { n: docs });
    return '';
}
function invCount(n) {
    if (!n.id)
        return null;
    const s = inventorySummary(n.id, 'own', repaint);
    return (s.data ? (s.data.totals || []).reduce((a, t) => a + (+t.rows || 0), 0) : 0) || null;
}
const hasSubs = (n) => kidsOf(n.key).some((k) => k.kind !== 'obj');
const instKids = (key) => kidsOf(key).filter((k) => k.kind !== 'obj');
function crumbsOf(n) {
    const out = [];
    for (let x = byKey(n.key) || n; x; x = x.parentKey ? byKey(x.parentKey) : null) {
        if (x.kind !== 'obj')
            out.unshift({ nodeId: x.nodeId, name: x.name });
    }
    return out.filter((c, i) => c.nodeId || i === out.length - 1);
}
const invView = (e) => {
    const n = e.card;
    const has = hasSubs(n);
    return {
        nodeId: n.id || null, institutionId: n.instId, hasKids: has, subsCount: has ? subTree(n.key).length : 0, directCount: has ? instKids(n.key).length : 0, repaint: () => repaint(), readOnly: !canEditAssets(),
        kids: has ? instKids(n.key).filter((k) => k.nodeId).map((k) => ({ nodeId: k.nodeId, name: k.name, hasKids: hasSubs(k), ids: [k, ...subTree(k.key)].map((x) => x.nodeId).filter(Boolean) })) : [],
        subs: has ? subTree(n.key).filter((k) => k.nodeId).map((k) => ({ nodeId: k.nodeId, name: k.name })) : [],
        levels: has ? levelsOf(n.key) : [],
        crumbs: crumbsOf(n),
    };
};
const levelsOf = (key, d = 1) => instKids(key).flatMap((k) => [...(k.nodeId ? [{ nodeId: k.nodeId, depth: d }] : []), ...levelsOf(k.key, d + 1)]);
const subTree = (key) => kidsOf(key).filter((k) => k.kind !== 'obj').flatMap((k) => [k, ...subTree(k.key)]);
const nodeInvView = (e) => ({ ...invView(e), level: nodeLevel(byKey(e.card.key) || e.card, hasSubs(e.card)), dept: (byKey(e.card.key) || e.card).codeLevel === 1, name: e.card.name,
    subs: subTree(e.card.key).filter((k) => k.nodeId).map((k) => ({ nodeId: k.nodeId, name: k.name })),
    fallbackDocs: (e.card.docs || []).filter((d) => d.type === 'inventory') });
function inventoryTab(e) { return inventoryTabHTML(invView(e)); }
function tabsHTML(e) {
    const n = e.card;
    const tabs = [['general', 'Общие сведения', null],
        ...(n.kind === 'inst' ? [['assets', 'Активы', null]] : []), ...(n.kind === 'obj' ? [] : [['inventory', invTx('tab'), invCount(n)], ['subs', n.kind === 'inst' ? 'Подведомственные' : invTx('tab.collect'), kidsOf(n.key).length]]),
        ['docs', 'Документы', n.docs.length], ['history', 'История', null]];
    const items = tabs.map(([k, l, c]) => `<button class="tab ${state.tab === k ? 'active' : ''}" data-cod-tab="${k}">${l}${c != null ? `<span class="tab-n">${c}</span>` : ''}</button>`).join('');
    return `<div class="card-nav plate-row plate-row-end">
    <button type="button" class="cod-phone-tabs" aria-haspopup="dialog" data-cod-sections>${esc(translate('mobile.ui.sections'))} · ${esc(tabs.find(([key]) => key === state.tab)?.[1] || tabs[0][1])} ▾</button>
    <div class="tabs plate-hang">${items}</div>${lifecycleScaleHTML(n, undefined, codModel(n))}</div>`;
}
function placeOf(n) {
    const inst = dictNode(n.instId);
    const parts = inst ? [inst.region, inst.district, inst.city].map(ref).filter(Boolean) : [];
    return parts.length ? parts.join(' · ') : n.region;
}
const zone = (block, label) => `data-note-block="${block}" data-note-label="${esc(label)}"`;
const ZONE_TAB = { 'cod-assets': 'assets', 'cod-docs': 'docs' };
const zoneTab = (target) => (target && ZONE_TAB[target.block]) || 'general';
export const cardSecs = { general: sections('cod.card.general.sections'), assets: sections('cod.card.assets.sections'), subs: sections('cod.card.subs.sections'), docs: sections('cod.card.docs.sections') };
const cs = (k, params) => translate(`pages.cod.card.${k}`, params);
const firstWords = (text, n = 6) => { const w = String(text || '').trim().split(/\s+/).filter(Boolean); return w.length > n ? `${w.slice(0, n).join(' ')}…` : w.join(' '); };
export function generalTab(e) {
    const n = e.card;
    const c = e.contact || {};
    const sec = cardSecs.general;
    const withContact = n.kind !== 'obj';
    const num = { inst: 1, contact: 2, assign: withContact ? 3 : 2, problem: withContact ? 4 : 3, service: withContact ? 5 : 4, inv: 6 };
    const box = (key, tone, title, summary, body, opts) => sec.section(key, num[key], tone, title, summary, body, opts);
    const inst = n.kind === 'obj' ? 'Объект' : 'Учреждение';
    const where = n.kind === 'obj' ? n.institution.name : regionShort(placeOf(n));
    const signs = [n.confidential && 'Конфиденциальное', n.inactive && 'Не активное', n.awaiting && cs('awaiting.mark')].filter(Boolean).join(', ') || 'нет';
    const awaitInfo = n.awaiting ? `<div class="ihint cod-await-info">${esc(awaitLabel(n))}${n.awaitingBy ? ` · ${esc(cs('awaiting.by', { who: n.awaitingBy, at: isoToRu(n.awaitingSince) }))}` : ''}</div>` : '';
    const problemBy = n.problemBy || n.problemAt ? `<div class="ihint">${esc(cs('problem.changed', { who: n.problemBy || '—', at: n.problemAt ? fmtDateTime(n.problemAt) : '' }))}</div>` : '';
    return `<div class="cod-col cod-col-single">
    ${box('inst', 'blue', inst, [where, n.property && n.property.toLowerCase()].filter(Boolean).join(' · '), `<div class="iform-grid">
      ${field('Наименование', n.name, true)}
      ${field(n.kind === 'obj' ? 'Подведомственное' : 'Вышестоящее учреждение', n.kind === 'obj' ? n.institution.name : ref(n.superior) || 'верхний уровень', true)}
      ${field('Область · район · город', placeOf(n))}${field('Имущество', n.property)}
      ${field('Признаки', signs)}
      ${n.confidential ? field('Допущенные пользователи', n.allowed.map((u) => u.name).join(', ')) : ''}
    </div>`, { attrs: zone('cod-inst', inst), note: true })}
    ${box('assign', 'amber', 'Назначение', [n.operator || cs('assign.none'), n.end && cs('assign.until', { date: n.end })].filter(Boolean).join(' · '), `<div class="sec-note">${esc(cs('assign.note'))} ${n.kind === 'obj' ? 'Оператор и даты берутся от подведомственного, их можно изменить.' : n.confidential ? 'Конфиденциальное: назначает администратор проекта, только из допущенных пользователей.' : 'Назначает начальник ЦОД; по конфиденциальным — администратор проекта.'}</div>
      <div class="iform-grid">${field('Оператор ЦОД', n.operator)}${field('Назначил', n.assignedBy ? `${n.assignedBy}, ${n.assignedAt}` : '')}${field('Дата начала работ', n.start)}${field('Дата завершения работ', n.end)}</div>`, { attrs: zone('cod-assign', 'Назначение'), note: true })}
    ${withContact ? box('contact', 'teal', 'Контакт исполнителя от учреждения', c.name || cs('contact.none'), `<div class="iform-grid">
      ${field('ФИО', c.name)}${field('Должность', c.position)}${field('Телефон', displayPhone(c.phone))}${field('Email', c.email)}
    </div>`, { attrs: zone('cod-contact', 'Контакт исполнителя'), note: true }) : ''}
    ${box('problem', 'rose', 'Проблематика', [n.awaiting ? cs('awaiting.mark') : '', firstWords(n.problem) || cs('problem.none')].filter(Boolean).join(' · '), `${awaitInfo}<textarea class="input cod-problem" data-cod-problem placeholder="Почему документы не предоставлены">${esc(n.problem)}</textarea>${problemBy}<div class="ihint">Попадает в отчёт для вышестоящего органа.</div>`, { attrs: zone('cod-problem', 'Проблематика'), note: true })}
    ${box('service', 'slate', 'Служебные', n.id ? `УЧ-${String(n.id).padStart(4, '0')}` : '', `<div class="iform-grid">${field('Номер карточки', n.id ? `УЧ-${String(n.id).padStart(4, '0')}` : '')}${field(cs('service.author'), n.author ? `${n.author}${n.created ? `, ${fmtDateTime(n.created)}` : ''}` : '')}</div>`)}
    ${n.kind === 'obj' ? '' : box('inv', 'green', invTx('node.title'), invTx(`node.level.${nodeLevel(byKey(n.key) || n, hasSubs(n))}`), nodeSummaryHTML(nodeInvView(e)))}
  </div>`;
}
function assetsTableHTML(assets, { editTz = false, notes = false, edit = true } = {}) {
    const input = (a, k, value) => !edit ? num(value) : `<input class="input cod-qty" inputmode="decimal" data-cod-qty="${a.code}|${k}" value="${value == null ? '' : String(value).replace('.', ',')}" placeholder="—">`;
    const sum = (land, k) => assets.filter((a) => a.land === land).reduce((s, a) => s + (+a[k] || 0), 0);
    const landUnits = (k) => assets.filter((a) => a.units).reduce((s, a) => s + (+a.units[k] || 0), 0);
    const hasLand = assets.some((a) => a.land);
    const keys = ['tz', 'declared', 'inventory', 'docs'];
    const rest = ['declared', 'inventory', 'docs'];
    return `<div class="icols dtbl-plate"><table class="itbl dtbl-grid cod-assets">
    <colgroup><col><col style="width:60px"><col style="width:120px"><col style="width:130px"><col style="width:130px"><col style="width:140px"></colgroup>
    <thead><tr><th>Код учёта</th><th>Ед.</th><th class="num">В ТЗ</th><th class="num">Заявлено</th><th class="num">По описи</th><th class="num">По документам</th></tr></thead>
    <tbody>${assets.map((a) => `<tr ${notes ? `data-note-field="code-${a.code}" data-note-label="${esc(a.name)}"` : ''}><td class="ell">${esc(a.name)}${notes ? '<span data-note-anchor></span>' : ''}</td><td>${esc(a.unit)}</td>
        <td class="num${editTz ? '' : ' cod-tz'}" ${editTz ? '' : 'title="Меняет только администратор проекта"'}>${editTz ? input(a, 'tz', a.tz) : num(a.tz)}</td>
        ${rest.map((k) => `<td class="num">${input(a, k, a[k])}</td>`).join('')}</tr>
        ${a.land ? `<tr class="cod-subrow"><td class="ell">${esc(a.name.split(' · ')[0])} · количество участков</td><td>ед</td><td class="num muted">нет в ТЗ</td>${rest.map((k) => `<td class="num">${input(a, 'u.' + k, a.units && a.units[k])}</td>`).join('')}</tr>` : ''}`).join('')}
    <tr class="cod-total"><td>Нефинансовые активы</td><td>ед</td>${keys.map((k) => `<td class="num">${num(sum(false, k) || null)}</td>`).join('')}</tr>
    ${hasLand ? `<tr class="cod-total"><td>Земля</td><td>га</td>${keys.map((k) => `<td class="num">${num(Math.round(sum(true, k) * 10) / 10 || null)}</td>`).join('')}</tr>
    <tr class="cod-total"><td>Земля</td><td>ед</td><td class="num">нет в ТЗ</td>${rest.map((k) => `<td class="num">${num(landUnits(k) || null)}</td>`).join('')}</tr>` : ''}
    </tbody></table></div>`;
}
const canEditAssets = () => hasRole(ROLE_BITS.admin | ROLE_BITS.cod);
function codeChipsHTML(assets) {
    return `<div class="cod-code-chips">${data.codes.map((c) => { const on = assets.some((a) => a.code === c.id); return `<button type="button" class="cod-code-chip ${on ? 'on' : ''}" data-cod-code="${c.id}" aria-pressed="${on}">${on ? '✓ ' : '+ '}${esc(c.name)}</button>`; }).join('')}</div>`;
}
let codesFoldOpen = false;
if (typeof document !== 'undefined')
    document.addEventListener('toggle', (ev) => {
        if (ev.target instanceof HTMLElement && ev.target.matches('.cod-intro-fold'))
            codesFoldOpen = (ev.target).open;
    }, true);
function assetsTab(e) {
    const n = e.card;
    const edit = canEditAssets();
    const admin = isAdmin();
    const text = 'Сколько имущества у учреждения по кодам учёта: «В ТЗ» — как прописано в техническом задании, «Заявлено» — что учреждение сообщило на старте, «По описи» — по описям и реестрам, «По документам» — по собранным документам.';
    const how = !edit ? ' Меняют администратор проекта и оператор ЦОД.'
        : ` Код учёта добавляется и убирается кнопками над таблицей, значения сохраняются при выходе из поля. «В ТЗ» ${admin ? 'меняет только администратор проекта' : 'меняет только администратор проекта, здесь — только просмотр'}.`;
    const fold = translate('pages.cod.assets.codes.fold', { n: n.assets.length, total: data.codes.length });
    const intro = `<details class="cod-intro-fold"${codesFoldOpen || !n.assets.length ? ' open' : ''}><summary>${esc(fold)}</summary><div class="ihint cod-intro">${text}${how}</div>${edit ? codeChipsHTML(n.assets) : ''}</details>`;
    const body = n.assets.length ? `${intro}${assetsTableHTML(n.assets, { notes: true, edit, editTz: edit && admin })}`
        : `${intro}<div class="iempty"><b>Активы не указаны</b><span>${edit ? 'Выберите коды учёта выше — по каждому появится строка.' : 'Коды учёта заводят администратор проекта и оператор ЦОД.'}</span></div>`;
    const own = cardSecs.assets.section('codes', 1, 'blue', 'Активы по кодам учёта', cs('codes', { n: n.assets.length }), body, { attrs: zone('cod-assets', 'Активы'), note: true });
    const byInv = n.id ? cardSecs.assets.section('inventory', 2, 'green', invTx('assets.title'), invTx(hasSubs(n) ? 'assets.summaryTree' : 'assets.summary'), inventoryAssetsHTML(invView(e))) : '';
    const bySubs = n.id && hasSubs(n) ? cardSecs.assets.section('inventorySubs', 3, 'violet', invTx('assets.subs'), cs('subsN', { n: invView(e).subsCount }), inventoryAssetsHTML(invView(e), 'kids')) : '';
    return own + byInv + bySubs;
}
const subFields = {
    name: { title: translate('pages.name.2'), read: k => k.name }, operator: { title: translate('pages.position.operator'), kind: 'list', read: k => k.operator || '—' },
    end: { title: translate('pages.ft.ends'), kind: 'date', nullable: true, read: k => ruToIso(k.end || '') },
    status: { title: translate('pages.status.2'), kind: 'list', read: k => statusOf(k.status).name },
    docs: { title: translate('pages.documents'), kind: 'number', read: k => data.views.get(k.key)?.card?.docs?.length },
};
function subsTab(e) {
    const n = e.card;
    const kids = kidsOf(n.key);
    if (!kids.length)
        return `<div class="iempty"><b>${n.kind === 'inst' ? 'Подведомственных нет' : 'Объектов пока нет'}</b><span>${n.kind === 'inst' ? 'Подведомственное заводится кнопкой «+ Подведомственное».' : 'Оператор ЦОД заводит объект кнопкой «+ Объект», когда по нему собираются отдельные документы.'}</span></div>`;
    const docsOf = (k) => { const x = data.views.get(k.key); return x && x.card ? x.card.docs.length : '—'; };
    if (state.subs.key !== n.key)
        state.subs = { key: n.key, page: 1 };
    const filtered = kids.filter(k => matchesFields(subFields, state.subs.fields, k));
    const last = Math.max(1, Math.ceil(filtered.length / state.size));
    const page = Math.min(state.subs.page, last);
    const rows = filtered.slice((page - 1) * state.size, page * state.size);
    return `<div class="reg-main ft-subs" data-subs-host>${railHTML(state.subs)}<div class="dtbl-plate cod-subs" data-cod-subs><div class="cod-subs-scroll"><table class="itbl dtbl-grid"><colgroup><col><col style="width:200px"><col style="width:130px"><col style="width:200px"><col style="width:120px"></colgroup>
    <thead><tr><th data-col="name">Наименование</th><th data-col="operator">Оператор ЦОД</th><th data-col="end">Завершение</th><th data-col="status">Статус</th><th data-col="docs" class="num">Документы</th></tr></thead>
    <tbody>${rows.length ? '' : '<tr><td colspan="5">Нет записей по выбранным фильтрам</td></tr>'}${rows.map((k) => `<tr data-cod-node="${esc(k.key)}" class="${k.flags.continues ? 'cod-row-cont' : ''}"><td class="ell">${esc(k.name)}</td><td class="ell">${esc(k.operator || '—')}</td><td class="num">${esc(k.end || '—')}</td><td>${statusChip(k)}</td><td class="num">${docsOf(k)}</td></tr>`).join('')}</tbody></table></div>
    <div class="dtbl-foot">${pagerHTML({ page, pageSize: state.size, total: filtered.length, sizes: PAGE_SIZES })}</div></div></div>`;
}
function viewerDocs(e) {
    return e.card.docs.map((d) => {
        if (!e.vdocs.has(d.id))
            e.vdocs.set(d.id, { id: String(d.id), type: d.kindName || (docType(d.type) || {}).name || 'Прочее', name: d.name, date: d.date, file: null });
        return e.vdocs.get(d.id);
    });
}
function loadDocFiles(list) {
    const want = list.filter((vd) => !vd.file && !vd.fileLoad);
    if (!want.length)
        return Promise.all(list.map((vd) => vd.fileLoad).filter(Boolean));
    const load = apiGet(`/documents?${listQuery({ filter: want.map((vd) => `id eq ${+vd.id}`).join(' or '), top: want.length, skip: 0 })}`)
        .then((body) => {
        (body.items || []).forEach((d) => {
            const vd = want.find((x) => x.id === String(d.id));
            if (!vd || !d.url)
                return;
            const f = serverFileOf(d);
            vd.file = { ...f, name: (d.files && d.files[0] && d.files[0].name) || f.name };
        });
    })
        .catch((err) => reportLoadFailure('файлы документов', err))
        .finally(() => { want.forEach((vd) => { vd.fileLoad = null; }); });
    want.forEach((vd) => { vd.fileLoad = load; });
    return load;
}
const ICON_MOVE = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 1.5v13M1.5 8h13M8 1.5 6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_DEL = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.8 6.5v5M9.2 6.5v5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const DOC_EDGE = { act: 'blue', tpEstate: 'teal', tpVehicle: 'violet', pud: 'amber', inventory: 'green', register: 'slate', letters: 'rose' };
function fitDocScroll() {
    [['[data-cod-brtbl]', 96]].forEach(([sel, gap]) => {
        const box = document.querySelector(sel);
        if (box)
            box.style.maxHeight = innerWidth < 900 ? '' : `${Math.max(240, innerHeight - box.getBoundingClientRect().top - gap)}px`;
    });
}
addEventListener('resize', () => fitDocScroll());
function docsTab(e) {
    const n = e.card;
    const set = n.requiredSet;
    const has = (c) => n.docs.some((d) => d.type === c);
    const mark = (c) => { const free = freeDocs(n, c).length; return `<li class="${free ? 'ok' : ''}">${free ? '✓' : '○'} ${esc(docType(c).name)}${has(c) ? ` <span class="muted">· свободных ${free} из ${n.docs.filter((d) => d.type === c).length}</span>` : ''}</li>`; };
    const dsec = cardSecs.docs;
    let didx = 0;
    const table = dsec.section('table', ++didx, 'blue', 'Документы', cs('docs', { n: n.docs.length }), `<div class="sec-note">Документы сгруппированы по типам · хранятся в карточке в E-state</div>
    <div class="cod-doc-scroll" data-cod-doc-scroll><table class="itbl dtbl-grid"><colgroup><col><col style="width:22%"><col style="width:18%"><col style="width:110px"></colgroup>
    <thead><tr><th>Файл</th><th>Относится к</th><th>Загрузил</th><th>Дата</th></tr></thead>
    <tbody>${DOC_TYPES.map((t) => {
        const items = n.docs.filter((d) => d.type === t.code);
        return `<tr class="cod-group" data-edge="${DOC_EDGE[t.code] || 'slate'}" data-note-field="type-${t.code}" data-note-label="${esc(t.name)}"><td colspan="4"><div class="cod-group-in">${esc(t.name)} <span class="muted">· ${items.length}</span><span data-note-anchor></span><button type="button" class="btn btn-ghost btn-sm cod-group-add" data-cod-pick-type="${t.code}" title="Выбрать файлы — все попадут в «${esc(t.name)}»">+ Файлы</button></div></td></tr>
      ${items.length ? items.map((d) => `<tr class="cod-doc-row" data-cod-view-doc="${d.id}" draggable="true" title="Открыть в просмотрщике"><td class="ell">${formatBadgeHTML(d.fileName) || '<span class="cod-doc-ico" aria-hidden="true"></span>'}${esc(d.name)}</td><td class="ell">${esc(n.name)}</td><td class="ell">${esc(d.who)}</td><td class="num"><span class="cod-doc-date">${esc(d.date)}</span><span class="cod-doc-acts"><button type="button" class="cod-ico-btn" data-cod-doc-move="${d.id}" title="Сменить тип документа" aria-label="Сменить тип">${ICON_MOVE}</button><button type="button" class="cod-ico-btn cod-danger" data-cod-doc-del="${d.id}" title="Удалить документ" aria-label="Удалить">${ICON_DEL}</button></span></td></tr>`).join('')
            : '<tr class="cod-none"><td colspan="4">нет документов</td></tr>'}`;
    }).join('')}</tbody></table></div>`, { attrs: zone('cod-docs', 'Документы'), cls: 'cod-doc-table', note: true, tools: '<button class="btn btn-primary btn-sm" data-cod-pick>+ Загрузить документ</button>' });
    const oc = ocList(e);
    const ocBlock = oc.length ? `${oc.slice(0, OC_SHOWN).map((x, i) => dsec.section(`oc${i}`, ++didx, 'blue', `Карточка ОЦ${oc.length > 1 ? ` ${i + 1}` : ''}`, [x.kind, x.status].filter(Boolean).join(' · '), `<dl>${[['Раздел', MOVABLE_TYPES.has(x.typeId) ? 'Движимое' : 'Недвижимое'], ['Тип ОЦ', x.kind], ['Номер', x.id], ['Документы', n.docs.filter((d) => d.oc === x.cardId).map((d) => d.name).join(', ')], ['Ответственный', n.operator], ['Создана', x.at]]
        .map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '—')}</dd>`).join('')}<dt>Статус</dt><dd>${chipHTML(x.status || '—', { tone: 'amber', dot: true })}</dd></dl>
      <button class="btn btn-primary btn-sm" data-cod-goto-oc="${i}">Перейти в карточку ОЦ →</button>`, { cls: 'cod-oc-card' })).join('')}
    ${e.card.cardsTotal > OC_SHOWN ? `<button class="btn btn-ghost cod-wide" data-cod-all-oc>${esc(cs('head.allOc', { n: e.card.cardsTotal.toLocaleString(getFormatLocale()) }))}</button>` : ''}
    ${n.flags.continues ? `<div class="inotice cod-cont-note">Сбор документов продолжается: карточка ОЦ создана, остальные документы ещё собираются. Когда все документы получены, оператор ЦОД нажимает «Сбор завершён» — признак снимается.</div>
      <button class="btn btn-ghost cod-wide" data-cod-finish>Сбор завершён</button>` : ''}` : '';
    const required = n.status === 'oc' && !set ? '' : dsec.section('required', ++didx, 'green', 'Обязательные документы для карточки ОЦ', cs(set ? 'ready.on' : 'ready.off'), `<div class="cod-req-h">Недвижимое</div><ul>${mark('act')}${mark('tpEstate')}</ul>
      <div class="cod-req-h">Транспортные средства</div><ul>${mark('tpVehicle')}</ul>
      ${set ? chipHTML('Обязательные документы собраны', { tone: 'green', ring: true, dot: true }) : ''}
      <button class="btn btn-primary cod-wide" data-cod-oc ${set && !n.inactive ? '' : 'disabled title="Сначала загрузите обязательные документы"'}>Создать карточку ОЦ</button>
      <div class="ihint">Одна пара «гос. акт + техпаспорт» — одна карточка ОЦ. Сбор документов при этом продолжается.</div>`, { cls: `cod-ready${set ? ' on' : ''}` });
    const upload = dsec.section('upload', ++didx, 'slate', 'Загрузить документ', cs('upload'), `<button type="button" class="cod-drop" data-cod-pick>Перетащите файл на экран или <u>выберите</u></button>
      <div class="ihint">После выбора файла укажете тип документа и к чему он относится.</div>`);
    const invOwn = n.kind === 'obj' || !n.id || !hasUnknownOwners(nodeInvView(e)) ? '' : dsec.section('owners', ++didx, 'green', invTx('docs.title'), invTx('docs.summary'), ownerDocsHTML(nodeInvView(e)));
    const invImp = n.kind === 'obj' || !n.id ? '' : dsec.section('inventory', ++didx, 'green', invTx('imp.title'), invTx('imp.summary'), importSectionHTML(n.id));
    const grow = `<div class="cod-docs">${table}<aside class="cod-side">${ocBlock}${required}${upload}${invOwn}${invImp}</aside></div>`;
    const vctx = state.vctx;
    return splitWrap(vctx && vctx.ui.viewer ? viewerHTML(vctx) : null, grow, n.docs.length);
}
const historyBase = (c) => `/cod/nodes/${c.id}`;
function historyTab(e) {
    if (!e.card.id)
        return '<div class="iempty"><b>Событий пока нет</b><span>История начинается с первой записи по учреждению: назначения, статуса, документа.</span></div>';
    const base = historyBase(e.card);
    return auditHTML(auditOf(base, repaint), base, repaint);
}
const TAB_HTML = { general: generalTab, assets: assetsTab, inventory: inventoryTab, subs: subsTab, docs: docsTab, history: historyTab };
function cardHTML(key) {
    const e = entryOf(key);
    if (e.error && !e.card)
        return `<div class="imain cod-main">${loadErrorHTML(e.error, { retryAttr: 'data-cod-retry' })}</div>`;
    if (!e.card)
        return `<div class="imain cod-main">${skeletonHTML({ key: 'cod-card', cols: 3, rows: 8 })}</div>`;
    const n = e.card;
    if (n.kind === 'obj' && (state.tab === 'assets' || state.tab === 'subs' || state.tab === 'inventory'))
        state.tab = 'docs';
    if (n.kind === 'sub' && state.tab === 'assets')
        state.tab = 'general';
    return `<div class="imain cod-main">${headHTML(e)}${tabsHTML(e)}<div class="ipane">${(TAB_HTML[state.tab] || generalTab)(e)}</div></div>`;
}
function blankForm() {
    return {
        name: '', property: 'Государственное', confidential: false, inactive: false, allowed: [],
        contact: { name: '', position: '', phone: '', email: '' }, assets: [], subs: [], kind: 'inst', error: '', busy: false,
    };
}
const blankSub = () => ({ name: '', property: 'Государственное', confidential: false, inactive: false, allowed: [], contact: { name: '', position: '', phone: '', email: '' }, assets: [] });
const propNames = () => (data.props.length ? data.props.map((p) => p.name) : ['Государственное', 'Муниципальное']);
const propId = (name) => { const p = data.props.find((x) => x.name === name); return p ? p.id : null; };
function formHTML() {
    const e = state.form;
    const users = allowUsers().map((u) => u.name);
    const codes = `<section class="cod-panel"><h3>Активы по кодам учёта <span class="muted">— выберите коды, по каждому раскрываются поля</span></h3>
      <div class="cod-code-chips">${data.codes.map((c) => { const on = e.assets.some((a) => a.code === c.id); return `<button type="button" class="cod-code-chip ${on ? 'on' : ''}" data-cod-code="${c.id}" aria-pressed="${on}">${on ? '✓ ' : ''}${esc(c.name)}</button>`; }).join('')}</div>
      ${e.assets.length ? assetsTableHTML(e.assets, { editTz: true }) : '<div class="ihint">Выберите хотя бы один код учёта.</div>'}</section>`;
    return `<div class="imain cod-main">
    <div class="ihead plate" data-edge="blue"><div class="ihead-main"><div class="ititle"><h2>${esc(e.fromCard ? translate('pages.cod.card.sub.newTitle') : 'Новое учреждение')}</h2><span class="muted">поля со звёздочкой обязательны</span></div></div>
      <div class="ihead-actions"><button class="btn btn-ghost btn-sm" data-cod-form-cancel>Отмена</button><button class="btn btn-primary btn-sm" data-cod-form-save ${e.busy ? 'disabled' : ''}>Создать карточку</button></div></div>
    ${e.error ? `<div class="iform-error">${esc(e.error)}</div>` : ''}
    <div class="cod-form-top">
      <section class="cod-panel cod-place" data-cod-place><h3>Учреждение</h3><div class="iform-grid">
        <label class="ifield wide"><span>Наименование учреждения *</span><input class="input" data-cf="name" value="${esc(e.name)}"></label>
        <label class="ifield wide"><span>Вышестоящее учреждение</span><div data-ni-sup>${institutionFieldHTML('codSuperior', null, { placeholder: e.sup ? e.sup.name : 'Выбрать — для подведомственного', clearLabel: 'Нет — верхний уровень' })}</div>
          <div class="ihint">Справочник учреждений системы. Выбрано вышестоящее — карточка заводится подведомственным.</div></label>
        <label class="ifield"><span>Область *</span><select class="select" data-ni-loc="region"></select></label>
        <label class="ifield"><span>Район</span><select class="select" data-ni-loc="district"></select></label>
        <label class="ifield"><span>Город или село</span><select class="select" data-ni-loc="city"></select></label>
        <div class="ifield"><span>Имущество *</span><div class="cod-radios">${propNames().map((p) => `<label class="cod-chk"><input type="radio" name="codProp" data-cf-prop value="${esc(p)}" ${e.property === p ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div></div>
        <div class="ifield"><span>Признаки</span><div class="cod-radios"><label class="cod-chk"><input type="checkbox" data-cf-flag="confidential" ${e.confidential ? 'checked' : ''}><span>Конфиденциальное</span></label><label class="cod-chk"><input type="checkbox" data-cf-flag="inactive" ${e.inactive ? 'checked' : ''}><span>Не активное</span></label></div></div>
        ${e.confidential ? `<div class="ifield wide"><span>Допущенные пользователи * — при «Конфиденциальное»</span><div class="cod-code-chips">${users.map((u) => `<button type="button" class="cod-code-chip ${e.allowed.includes(u) ? 'on' : ''}" data-cf-allow="${esc(u)}">${e.allowed.includes(u) ? '✓ ' : '+ '}${esc(u)}</button>`).join('')}</div></div>` : ''}
      </div></section>
      <section class="cod-panel"><h3>Контакт исполнителя от учреждения</h3><div class="iform-grid cod-one">
        <label class="ifield"><span>ФИО *</span><input class="input" data-cc="name" value="${esc(e.contact.name)}"></label>
        <label class="ifield"><span>Должность</span><input class="input" data-cc="position" value="${esc(e.contact.position)}"></label>
        <label class="ifield"><span>Телефон *</span><input class="input" type="tel" inputmode="tel" data-cc="phone" value="${esc(e.contact.phone)}" placeholder="+996 555 123 456" maxlength="50"></label>
        <label class="ifield"><span>Email</span><input class="input" type="email" data-cc="email" value="${esc(e.contact.email)}" placeholder="name@mail.kg"></label>
      </div></section>
    </div>
    ${codes}
    <section class="cod-panel"><div class="cod-panel-head"><h3>Подведомственные <span class="muted">у каждого — свои поля и свой контакт исполнителя</span></h3><button class="btn btn-ghost btn-sm" data-cf-sub-add>+ Подведомственное</button></div>
      ${e.subs.length ? e.subs.map((x, i) => subFormHTML(x, i, users)).join('') : '<div class="ihint">Можно добавить сейчас или позже из карточки учреждения.</div>'}</section>
  </div>`;
}
function subFormHTML(x, i, users) {
    const t = (k, params) => translate(`pages.cod.card.${k}`, params);
    return `<div class="cod-sub-box" data-cf-sub-box="${i}">
    <div class="cod-panel-head"><h3>${esc(t('sub.title', { n: i + 1 }))}</h3><button class="btn btn-ghost btn-sm" data-cf-sub-del="${i}">Убрать</button></div>
    <div class="cod-form-top">
      <div class="iform-grid">
        <label class="ifield wide"><span>Наименование подведомственного *</span><input class="input" data-cs-name="${i}" value="${esc(x.name)}"></label>
        <div class="ihint wide">${esc(t('sub.place'))}</div>
        <div class="ifield"><span>Имущество *</span><div class="cod-radios">${propNames().map((p) => `<label class="cod-chk"><input type="radio" name="codPropS${i}" data-cs-prop="${i}" value="${esc(p)}" ${x.property === p ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div></div>
        <div class="ifield"><span>Признаки</span><div class="cod-radios"><label class="cod-chk"><input type="checkbox" data-cs-flag="${i}|confidential" ${x.confidential ? 'checked' : ''}><span>Конфиденциальное</span></label><label class="cod-chk"><input type="checkbox" data-cs-flag="${i}|inactive" ${x.inactive ? 'checked' : ''}><span>Не активное</span></label></div></div>
        ${x.confidential ? `<div class="ifield wide"><span>Допущенные пользователи * — при «Конфиденциальное»</span><div class="cod-code-chips">${users.map((u) => `<button type="button" class="cod-code-chip ${x.allowed.includes(u) ? 'on' : ''}" data-cs-allow="${i}" data-user="${esc(u)}">${x.allowed.includes(u) ? '✓ ' : '+ '}${esc(u)}</button>`).join('')}</div></div>` : ''}
      </div>
      <div class="iform-grid cod-one">
        <label class="ifield"><span>ФИО исполнителя *</span><input class="input" data-cs-c="${i}|name" value="${esc(x.contact.name)}"></label>
        <label class="ifield"><span>Должность</span><input class="input" data-cs-c="${i}|position" value="${esc(x.contact.position)}"></label>
        <label class="ifield"><span>Телефон *</span><input class="input" type="tel" inputmode="tel" data-cs-c="${i}|phone" value="${esc(x.contact.phone)}" placeholder="+996 555 123 456" maxlength="50"></label>
        <label class="ifield"><span>Email</span><input class="input" type="email" data-cs-c="${i}|email" value="${esc(x.contact.email)}" placeholder="name@mail.kg"></label>
      </div>
    </div>
  </div>`;
}
function importHTML() {
    const r = IMPORT_RESULT;
    return `<div class="imain cod-main"><div class="cod-cols2">
    <section class="cod-panel cod-accent"><h2 class="cod-h2">Загрузка списка учреждений</h2><div class="ihint">Excel или таблица в Word · одна строка — одно учреждение или подведомственное</div>
      <label class="cod-drop"><input type="file" hidden accept=".xlsx,.xls,.docx" data-cod-import-file>${state.imported ? `${esc(r.file)} · ${r.created + r.duplicates + r.errors} строк · загружено` : 'Перетащите файл или <u>выберите</u>'}</label>
      ${state.imported ? `<div class="cod-tiles small"><div class="cod-tile ok"><b>${r.created}</b><span>Создано</span></div><div class="cod-tile warn"><b>${r.duplicates}</b><span>Дубли — не созданы</span></div><div class="cod-tile bad"><b>${r.errors}</b><span>Ошибки — не созданы</span></div></div>
      <table class="itbl dtbl-grid"><colgroup><col style="width:80px"><col><col></colgroup><thead><tr><th>Строка</th><th>Учреждение</th><th>Результат</th></tr></thead>
      <tbody>${r.rows.map((x) => `<tr><td class="num">${x.line}</td><td class="ell">${esc(x.name || '—')}</td><td>${chipHTML(x.kind === 'dup' ? 'Дубль' : 'Ошибка', { tone: x.kind === 'dup' ? 'amber' : 'rose' })} <span class="muted">${esc(x.note)}</span></td></tr>`).join('')}</tbody></table>
      <div class="cod-panel-foot"><button class="btn btn-ghost btn-sm" data-cod-export="Excel">Выгрузить дубли и ошибки</button><button class="btn btn-primary btn-sm" data-cod-go="list">Готово</button></div>` : ''}
    </section>
    <section class="cod-panel"><h3>Что происходит</h3><ol class="cod-steps">
      <li>Данные из строк сразу попадают в поля карточек — отдельного шага распознавания нет.</li>
      <li>Дубль — учреждение с тем же наименованием и тем же вышестоящим уже есть.</li>
      <li>Ошибка — нет обязательного поля.</li>
      <li>Созданные карточки — в статусе «Создана».</li></ol>
      <div class="inotice">После загрузки администратор проекта отмечает «Конфиденциальное» у нужных учреждений до назначения оператора ЦОД.</div></section>
  </div></div>`;
}
const reports = new Map();
const forgetReports = () => reports.clear();
function loadOnce(key, fn) {
    let s = reports.get(key);
    if (s)
        return s;
    s = { loading: true, error: null, data: null };
    reports.set(key, s);
    fn().then((v) => { s.data = v; }).catch((e) => { s.error = e; }).finally(() => { s.loading = false; repaint(); });
    return s;
}
const and = (...parts) => parts.filter(Boolean).map((p) => `(${p})`).join(' and ');
const odataText = (s) => String(s).trim().toLowerCase().replace(/'/g, "''");
function repFilter() {
    const r = state.rep;
    return and(r.region ? `region/id eq ${+r.region}` : '', r.operator ? `operator/id eq ${+r.operator}` : '', r.conf && isAdmin() ? '' : 'confidential eq false');
}
const summaryOf = (filter) => loadOnce(`s|${filter}`, () => apiGet(`/cod/report/summary?${listQuery({ filter: filter || undefined })}`));
const pageOf = (filter, { top, skip, orderBy }) => loadOnce(`p|${filter}|${top}|${skip}|${orderBy}`, () => apiGet(`/cod/report/items?${listQuery({ filter: filter || undefined, top, skip, orderBy })}`));
function repRow(i) {
    return {
        id: i.id, key: i.object_name ? `o${i.id}` : `i${i.institution.id}`, kind: i.kind || '',
        name: i.name || i.object_name || i.institution.name, region: ref(i.region) || '', operator: ref(i.operator),
        operatorId: i.operator ? i.operator.id : null,
        status: statusById(i.status_id).code, confidential: !!i.confidential, inactive: !!i.inactive, ready: !!i.required_ready,
        flags: { overdue: !!i.overdue, continues: !!i.collect_continues }, end: isoToRu(i.work_end), days: i.overdue_days || 0,
        problem: i.problem || '', contact: i.contact || '', subs: i.subordinates || '',
        problemBy: ref(i.problem_by) || '', problemAt: i.problem_at || null,
        awaiting: !!i.awaiting_reply, awaitingSince: i.awaiting_since || null, ocCards: i.oc_cards || [],
        subsTotal: i.subordinates_total || 0, subsPending: i.subordinates_pending || 0,
        opName: i.operator_name || ref(i.operator) || '', opPhone: i.operator_phone || '', opEmail: i.operator_email || '',
        exName: i.contact_name || '', exPhone: i.contact_phone || '', exEmail: i.contact_email || '',
    };
}
const lists = {};
function listOf(name, sig, sort) {
    const l = lists[name] || (lists[name] = { sig, page: 1, sort });
    if (l.sig !== sig) {
        l.sig = sig;
        l.page = 1;
    }
    return l;
}
const pageArgs = (l) => ({ top: state.size, skip: (l.page - 1) * state.size, orderBy: orderByOf(l.sort) });
const totalOf = (data, fallback) => ((data.metadata || {}).pagination || {}).total_count ?? fallback;
const cardsWord = (n) => plural(n, rp('count.one'), rp('count.few'), rp('count.many'));
const CARD_COLS = {
    name: { label: 'pages.cod.export.col.name', sort: 'institution/name', width: 0, minWidth: 220 },
    region: { label: 'pages.cod.export.col.region', sort: 'region/name', width: 130, minWidth: 90 },
    operator: { label: 'pages.cod.export.col.operator', sort: 'operator/name', width: 180, minWidth: 110 },
    status: { label: 'pages.cod.export.col.status', sort: 'status/name', width: 230, minWidth: 140 },
    end: { label: 'pages.cod.export.col.workEnd', sort: 'work_end', width: 130, minWidth: 96 },
    days: { label: 'pages.cod.export.col.overdueDays', num: true, align: 'right', width: 110, minWidth: 80 },
    problem: { label: 'pages.cod.export.col.problem', width: 260, minWidth: 140 },
};
const cardLayout = (name, cols) => tableLayout(`inside.cod.list.${name}.columns`, cols.map((k) => ({ ...CARD_COLS[k], key: k, label: name === 'late' && LATE_LABELS[k] ? rp(LATE_LABELS[k]) : translate(CARD_COLS[k].label), cls: `cod-c-${k}` })));
const LATE_LABELS = { end: 'late.col.end', days: 'late.col.days' };
function cardCell(k, n) {
    const text = (v, empty = '—') => (v ? `<span title="${esc(v)}">${esc(v)}</span>` : `<span class="muted">${esc(empty)}</span>`);
    switch (k) {
        case 'name': return `<b title="${esc(n.name)}">${esc(n.name)}</b>`;
        case 'region': return text(regionShort(n.region), NO_REGION);
        case 'operator': return text(n.operator, NO_OPERATOR);
        case 'status': return statusCellHTML(n);
        case 'end': return text(n.end);
        case 'days': return n.days ? `<span class="cod-late-days">${n.days}</span>` : '<span class="muted">—</span>';
        default: return n.problem ? text(n.problem) : n.awaiting ? `<span class="muted">${esc(rp('problem.none'))}</span>` : '';
    }
}
function cardListHTML(name, l, s, cols, empty, skelKey) {
    if (s.error)
        return loadErrorHTML(s.error, { retryAttr: 'data-cod-rep-retry' });
    if (!s.data)
        return skeletonHTML({ key: skelKey, cols: 3, rows: 3 });
    const rows = (s.data.items || []).map(repRow);
    const total = totalOf(s.data, rows.length);
    if (!rows.length && l.page === 1)
        return `<div class="ihint">${esc(empty)}</div>`;
    const lay = cardLayout(name, cols);
    l.cols = cols;
    const defs = layoutColumns(lay);
    return `<div class="cod-list" data-cod-list="${name}">${countHTML(total, cardsWord(total))}
    <div class="dtbl-plate dtbl-plate-fit" ${layoutBoxAttrs(lay)}><table class="dtbl-grid cod-cards" data-layout>${layoutColGroupHTML(lay)}${gridHeadHTML(defs, l.sort, { resizable: true })}
      <tbody>${rows.map((n) => `<tr data-row="${esc(n.key)}" tabindex="0" title="${esc(rp('open'))}">${defs.map((c) => `<td class="${c.num ? 'num ' : ''}${c.cls}">${cardCell(c.key, n)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="dtbl-foot">${pagerHTML({ page: l.page, pageSize: state.size, total, sizes: PAGE_SIZES })}</div></div>`;
}
const countsOf = (summary) => Object.fromEntries((summary.by_status || []).filter((x) => x.item).map((x) => [statusById(x.item.id).code, x.count]));
const sumOf = (counts) => Object.values(counts).reduce((s, v) => s + v, 0);
const LEVELS = ['', 'inst', 'sub', 'obj'];
const levelFilter = () => (state.rep.level ? `kind eq '${state.rep.level}'` : '');
const tabFilter = () => and(repFilter(), levelFilter());
function reportFilters(extra = '', { level = false } = {}) {
    const r = state.rep;
    const regions = [...new Map(nodes().filter((n) => n.regionId).map((n) => [n.regionId, n.region])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'ru'));
    const ops = operatorUsers().map((u) => [u.id, u.name]);
    const opt = (list, value, empty) => `<option value="">${esc(empty)}</option>${list.map(([id, name]) => `<option value="${id}" ${String(id) === String(value) ? 'selected' : ''}>${esc(regionShort(name))}</option>`).join('')}`;
    const levels = level ? `<select class="select" data-cod-rf="level">${LEVELS.map((v) => `<option value="${v}" ${v === r.level ? 'selected' : ''}>${esc(rp(`level.${v || 'all'}`))}</option>`).join('')}</select>` : '';
    return `<div class="cod-filters">
    <select class="select" data-cod-rf="region">${opt(regions, r.region, rp('region.all'))}</select>
    <select class="select" data-cod-rf="operator">${opt(ops, r.operator, rp('operator.all'))}</select>
    ${levels}
    ${extra}
    ${isAdmin() ? `<label class="cod-chk"><input type="checkbox" data-cod-rconf ${r.conf ? 'checked' : ''}><span>${esc(rp('conf'))}</span></label>` : `<span class="ihint">${esc(rp('conf.hint'))}</span>`}
  </div>`;
}
const REPORT_EXPORT_COLS = ['name', 'region', 'operator', 'status', 'awaiting_reply', 'work_end', 'overdue_days', 'contact', 'problem', 'problem_by', 'problem_at'];
const HIGHER_EXPORT_COLS = ['name', 'subordinates_pending', 'operator_name', 'operator_contacts', 'contact_name', 'contact_contacts', 'problem'];
const EXPORT_COL_LABEL = {
    name: 'pages.cod.export.col.name', region: 'pages.cod.export.col.region', operator: 'pages.cod.export.col.operator',
    status: 'pages.cod.export.col.status', work_end: 'pages.cod.export.col.workEnd', overdue_days: 'pages.cod.export.col.overdueDays',
    subordinates: 'pages.cod.export.col.subordinates', contact: 'pages.cod.export.col.contact', problem: 'pages.cod.export.col.problem',
    collect_continues: 'pages.cod.export.col.continues',
    operator_name: 'pages.cod.export.col.opName', operator_phone: 'pages.cod.export.col.opPhone', operator_email: 'pages.cod.export.col.opEmail',
    contact_name: 'pages.cod.export.col.exName', contact_phone: 'pages.cod.export.col.exPhone', contact_email: 'pages.cod.export.col.exEmail',
    subordinates_pending: 'pages.cod.rep.higher.col.subs', operator_contacts: 'pages.cod.rep.higher.col.opContacts', contact_contacts: 'pages.cod.rep.higher.col.exContacts',
    awaiting_reply: 'pages.cod.rep.st.awaiting', problem_by: 'pages.cod.rep.col.problemBy', problem_at: 'pages.cod.rep.col.problemAt',
};
const REPORT_CATEGORY = new Set(['region', 'operator', 'status', 'awaiting_reply', 'problem_by', 'operator_name']);
function exportReport(anchor, toast) {
    const higher = state.view === 'higher';
    const filter = higher ? higherFilter() : and(tabFilter(), 'inactive eq false', pickFilter(), statusPart());
    const labels = Object.fromEntries(STATUSES.map((st) => [`status:${st.id}`, st.name]));
    labels.yes = translate('pages.cod.export.yes');
    const path = `/cod/report/items/export?${listQuery({ filter: filter || undefined, orderBy: 'institution/name' })}`;
    const title = translate(higher ? 'pages.cod.export.title.higher' : 'pages.cod.export.title.report');
    const screen = higher ? HIGHER_EXPORT_COLS : REPORT_EXPORT_COLS;
    const keys = [...screen, ...Object.keys(EXPORT_COL_LABEL).filter((k) => !screen.includes(k) && !/_(phone|email)$/.test(k))];
    const columns = keys.map((key) => ({ key, label: translate(EXPORT_COL_LABEL[key]), num: key === 'overdue_days', cat: REPORT_CATEGORY.has(key) }));
    openExportDialog({
        anchor, storeKey: higher ? 'cod.higher' : 'cod.report', title, columns, screen,
        counts: { all: null }, context: [],
        text: (key, row) => row[key], loadSample: () => csvSample(apiPostText, parseCsv, path, { title, labels }, columns),
        onExport: async (req) => {
            try {
                const { rows } = await apiDownload(path, { format: req.format, title, columns: req.columns, labels, look: req.look, pdf: req.pdf });
                toast(`${translate('pages.rows.exported')} ${rows ?? ''}`, 'ok');
                return rows;
            }
            catch (e) {
                showFailure(e, { toast, title: translate('pages.export.failed') });
                throw e;
            }
        },
    });
}
async function exportBranch(toast) {
    const b = state.brList;
    if (!b)
        return;
    try {
        const page = await apiGet(`/cod/report/branches/${b.id}/items?${listQuery({ filter: and(tabFilter(), "group eq 'remaining'"), top: 100 })}`);
        const ids = (page.items || []).map((i) => i.id);
        if (!ids.length)
            return;
        const { rows } = await apiDownload(`/cod/report/items/export?${listQuery({ filter: `id in (${ids.join(',')})`, orderBy: 'institution/name' })}`, {
            format: 'xlsx',
            title: rp('branches.list.remaining', { name: b.name }),
            columns: REPORT_EXPORT_COLS.map((key) => ({ key, label: translate(EXPORT_COL_LABEL[key]) })),
            labels: { ...Object.fromEntries(STATUSES.map((st) => [`status:${st.id}`, st.name])), yes: translate('pages.cod.export.yes') },
        });
        toast(`${translate('pages.rows.exported')} ${rows ?? ''}`, 'ok');
    }
    catch (e) {
        showFailure(e, { toast, title: translate('pages.export.failed') });
    }
}
const BAR_ORDER = ['created', 'assigned', 'collecting', 'collected', 'oc'];
function stackHTML(counts, scaleTo, { labels = false, drill = '', who = '' } = {}) {
    const total = sumOf(counts);
    const width = scaleTo ? (total / scaleTo) * 100 : 100;
    const segs = BAR_ORDER.map((code) => [code, counts[code] || 0]).filter(([, v]) => v);
    return `<div class="cod-stack" style="--w:${width}%">${segs.map(([code, v]) => {
        const st = statusOf(code);
        const pct = Math.round((v / total) * 100);
        const cls = `cod-seg lc-${st.tone}${code === 'created' ? ' hatch' : ''}`;
        const label = labels && pct >= 8 ? `<i>${v}</i>` : '';
        if (drill === null)
            return `<span class="${cls}" style="flex:${v}" data-tip="${esc(`${who ? who + ' · ' : ''}${st.name}: ${v} из ${total} (${pct}%)`)}">${label}</span>`;
        return `<button type="button" class="${cls}" style="flex:${v}" data-cod-drill="${esc(drill)}&status=${code}"
      data-tip="${esc(`${who ? who + ' · ' : ''}${st.name}: ${v} из ${total} (${pct}%) — нажмите, чтобы открыть список`)}" aria-label="${esc(st.name)}: ${v}">${label}</button>`;
    }).join('')}</div>`;
}
function legendHTML(counts) {
    return `<div class="cod-legend">${BAR_ORDER.map((code) => {
        const st = statusOf(code);
        return `<span class="cod-leg"><i class="cod-sw lc-${st.tone}${code === 'created' ? ' hatch' : ''}"></i>${esc(st.name)} <b>${counts[code] || 0}</b></span>`;
    }).join('')}</div>`;
}
const rp = (k, params) => translate(`pages.cod.rep.${k}`, params);
const repSec = sections('cod.report.sections');
const hiSec = sections('cod.higher.sections');
const countOf = (n, base) => `${n} ${plural(n, rp(`${base}.one`), rp(`${base}.few`), rp(`${base}.many`))}`;
const whoFilter = (key, id) => (id ? `${key}/id eq ${+id}` : `${key}/id eq null`);
function pickFilter() {
    const p = state.rep.pick;
    return p ? whoFilter(p.key, p.id) : '';
}
const ddmm = (iso) => (isoToRu(iso) || '').slice(0, 5);
const awaitingHTML = (n) => (n.awaiting
    ? `<span class="cod-await">${esc(n.awaitingSince ? rp('awaiting.since', { date: ddmm(n.awaitingSince) }) : rp('awaiting.label'))}</span>` : '');
const ocLinkHTML = (n) => (n.status === 'oc' && n.ocCards.length
    ? `<button type="button" class="cod-link cod-oc-link" data-cod-ocgo="${esc(n.ocCards.map((c) => `${c.id}~${c.eni || c.id}`).join('|'))}">${esc(rp('oc.go'))}${n.ocCards.length > 1 ? ` (${n.ocCards.length})` : ''}</button>` : '');
const statusCellHTML = (n) => `<span class="cod-st">${statusChip(n)}${awaitingHTML(n)}${ocLinkHTML(n)}</span>`;
const daysHTML = (d) => (d ? `<span class="cod-br-late">${esc(rp('days', { n: d }))}</span>` : '<span class="muted">—</span>');
const problemCellHTML = (n) => (!n.awaiting ? ''
    : n.problem ? `<span class="cod-br-problem" title="${esc(n.problem)}">${esc(n.problem)}</span>` : `<span class="muted">${esc(rp('problem.none'))}</span>`);
const BR_STATUS = {
    overdue: 'overdue eq true', awaiting: 'awaiting_reply eq true',
    collecting: 'status_id eq 34003', assigned: 'status_id eq 34002', created: 'status_id eq 34001', collected: "group eq 'collected'",
};
const BR_BTNS = ['all', 'overdue', 'awaiting', 'collecting', 'assigned', 'created', 'collected'];
const statusPart = () => BR_STATUS[state.brStatus] || '';
const repWait = (head, ...states) => {
    const bad = states.find((s) => s.error);
    if (bad)
        return `<div class="imain cod-main">${head}${loadErrorHTML(bad.error, { retryAttr: 'data-cod-rep-retry' })}</div>`;
    if (states.some((s) => !s.data))
        return `<div class="imain cod-main">${head}${skeletonHTML({ key: 'cod-report', cols: 4, rows: 8 })}</div>`;
    return '';
};
const branchesOf = (filter) => loadOnce(`b|${filter}`, () => apiGet(`/cod/report/branches?${listQuery({ filter: filter || undefined })}`));
const branchItemsOf = (id, filter, group, { top, skip, orderBy }) => loadOnce(`bi|${id}|${filter}|${group}|${top}|${skip}|${orderBy}`, () => apiGet(`/cod/report/branches/${id}/items?${listQuery({ filter: and(filter, `group eq '${group}'`), top, skip, orderBy })}`));
function branchRow(i) {
    return {
        ...repRow(i), parentId: i.parent_id ?? null,
        total: i.total || 0, collected: i.collected || 0, remaining: i.remaining || 0, maxDays: i.max_overdue_days || 0,
    };
}
const STATUS_ORDER = (code) => STATUSES.findIndex((s) => s.code === code);
const BR_SORTERS = {
    name: (a, b) => a.name.localeCompare(b.name, 'ru'),
    operator: (a, b) => (a.operator || '').localeCompare(b.operator || '', 'ru'),
    status: (a, b) => STATUS_ORDER(a.status) - STATUS_ORDER(b.status) || (a.awaiting - b.awaiting),
    ready: (a, b) => (a.total ? a.collected / a.total : 0) - (b.total ? b.collected / b.total : 0) || b.remaining - a.remaining,
    late: (a, b) => a.maxDays - b.maxDays,
};
export function branchOrder(rows, { flat = false, open = new Set(), sort = null } = {}) {
    const ids = new Set(rows.map((r) => r.id));
    const kids = new Map();
    const roots = [];
    rows.forEach((r) => {
        if (flat || r.parentId == null || !ids.has(r.parentId)) {
            roots.push(r);
            return;
        }
        if (!kids.has(r.parentId))
            kids.set(r.parentId, []);
        kids.get(r.parentId).push(r);
    });
    const by = sort && BR_SORTERS[sort.key];
    const cmp = by ? (a, b) => (sort.dir === 'desc' ? -1 : 1) * by(a, b) || a.name.localeCompare(b.name, 'ru') : null;
    const out = [];
    const walk = (list, lvl) => (cmp ? [...list].sort(cmp) : list).forEach((n) => {
        const k = kids.get(n.id) || [];
        out.push({ n, lvl, kids: k.length > 0 });
        if (k.length && open.has(n.id))
            walk(k, lvl + 1);
    });
    walk(roots, 0);
    return { out, parents: [...kids.keys()] };
}
function branchListHTML(filter) {
    const b = state.brList;
    if (!b)
        return '';
    const l = listOf('branch', `${b.id}|${filter}`, { key: 'institution/name', dir: 'asc' });
    const s = branchItemsOf(b.id, filter, 'remaining', pageArgs(l));
    const head = `<div class="cod-panel-head"><h3>${esc(rp('branches.list.remaining', { name: b.name }))}</h3><span class="cod-panel-acts">
    <button type="button" class="btn btn-ghost btn-sm" data-cod-brexport>${esc(rp('list.export'))}</button>
    <button type="button" class="btn btn-ghost btn-sm" data-cod-brsection="${esc(b.key)}">${esc(rp('list.openSection'))}</button>
    <button type="button" class="btn btn-ghost btn-sm" data-cod-brlist="">${esc(rp('close'))}</button></span></div>`;
    return `<div class="cod-br-list">${head}${cardListHTML('branch', l, s, ['name', 'operator', 'status', 'days', 'problem'], rp('list.empty'), 'cod-br-list')}</div>`;
}
const brCls = (k) => (k === 'ready' || k === 'late' ? 'num' : k === 'name' ? 'cod-br-name' : '');
const branchLayout = () => tableLayout('inside.cod.branches.v2.columns', [
    { key: 'name', label: rp('branches.col.name'), sort: 'name', width: 0, minWidth: 260, pinned: true, cls: 'cod-br-name' },
    { key: 'operator', label: rp('branches.col.operator'), sort: 'operator', width: 190, minWidth: 110 },
    { key: 'status', label: rp('branches.col.status'), sort: 'status', width: 280, minWidth: 160 },
    { key: 'ready', label: rp('branches.col.ready'), sort: 'ready', num: true, width: 120, minWidth: 90 },
    { key: 'late', label: rp('branches.col.late'), sort: 'late', num: true, width: 120, minWidth: 90 },
    { key: 'problem', label: rp('branches.col.problem'), width: 280, minWidth: 140 },
]);
function branchesHTML(base) {
    const all = branchesOf(base);
    const filter = and(base, statusPart());
    const s = branchesOf(filter);
    const flat = state.rep.level === 'sub' || state.rep.level === 'obj';
    const tools = flat ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-cod-brall="1">${esc(rp('branches.expandAll'))}</button>
      <button type="button" class="btn btn-ghost btn-sm" data-cod-brall="">${esc(rp('branches.collapseAll'))}</button>`;
    const title = rp('branches.title');
    const box = (summary, body) => repSec.section('branches', 1, 'violet', title, summary, body, { tools, cls: 'cod-br' });
    const bad = s.error || all.error;
    if (bad)
        return box('', loadErrorHTML(bad, { retryAttr: 'data-cod-rep-retry' }));
    if (!s.data || !all.data)
        return box('', skeletonHTML({ key: 'cod-branches', cols: 6, rows: 6 }));
    const counts = all.data.status_counts || {};
    const btns = `<div class="cod-stbtns" role="group" aria-label="${esc(rp('st.group'))}">${BR_BTNS.map((k) => {
        const on = k === 'all' ? !state.brStatus : state.brStatus === k;
        return `<button type="button" class="cod-stbtn${k === 'overdue' ? ' cod-stbtn-late' : ''}${on ? ' on' : ''}" data-cod-brst="${k === 'all' ? '' : k}" aria-pressed="${on}">${esc(rp(`st.${k}`))}<b>${counts[k] ?? 0}</b></button>`;
    }).join('')}</div>`;
    const rows = (s.data.items || []).map(branchRow);
    const sum = s.data.summary || {};
    const summary = [countOf(rows.filter((r) => r.parentId == null).length, 'inst'), rp('sec.remaining', { n: sum.remaining || 0 })].join(' · ');
    const lay = branchLayout();
    const cols = layoutColumns(lay);
    const { out } = branchOrder(rows, { flat, open: state.brOpen, sort: state.brSort });
    const groups = [];
    out.forEach((x) => { if (x.lvl === 0 || !groups.length)
        groups.push([]); groups[groups.length - 1].push(x); });
    const last = Math.max(1, Math.ceil(groups.length / state.size));
    state.brPage = Math.min(state.brPage, last);
    const shown = groups.slice((state.brPage - 1) * state.size, state.brPage * state.size).flat();
    const line = ({ n, lvl, kids }) => {
        const open = state.brOpen.has(n.id);
        const caret = kids ? `<button type="button" class="cod-caret${open ? ' open' : ''}" data-cod-brcaret="${n.id}" aria-expanded="${open}" aria-label="${esc(n.name)}"></button>` : '<span class="cod-caret-gap"></span>';
        const ready = `<button type="button" class="cod-num-btn" data-cod-brlist="${esc(`${n.id}|${n.key}|${n.name}`)}"${n.remaining ? '' : ' disabled'} title="${esc(rp('branches.readyHint'))}">${esc(rp('ofTotal', { n: n.collected, m: n.total }))}</button>`;
        const value = {
            name: `<span class="cod-br-in" style="--lvl:${lvl}">${caret}<button type="button" class="cod-link" data-cod-node="${esc(n.key)}" title="${esc(n.name)}">${esc(n.name)}</button></span>`,
            operator: n.operator ? esc(n.operator) : '<span class="muted">—</span>',
            status: statusCellHTML(n), ready,
            late: daysHTML(n.maxDays),
            problem: problemCellHTML(n),
        };
        return `<tr data-rk="b${n.id}" class="cod-br-l${lvl}${n.inactive ? ' cod-br-off' : ''}">${cols.map((c) => `<td class="${brCls(c.key)}">${value[c.key]}</td>`).join('')}</tr>`;
    };
    const sumValue = {
        name: `<b>${esc(rp('total'))}</b>`, operator: '', status: '', problem: '',
        ready: `<b>${esc(rp('ofTotal', { n: sum.collected || 0, m: sum.total || 0 }))}</b>`,
        late: daysHTML(sum.max_overdue_days),
    };
    return box(summary, `${btns}
    ${rows.length ? `<div class="cod-tbl-scroll dtbl-plate" data-cod-brtbl ${layoutBoxAttrs(lay)}><table class="itbl dtbl-grid cod-br-tbl" data-layout>${layoutColGroupHTML(lay)}${gridHeadHTML(cols, state.brSort, { resizable: true })}
      <tbody>${shown.map(line).join('')}
      <tr class="cod-tbl-sum">${cols.map((c) => `<td class="${brCls(c.key)}">${sumValue[c.key]}</td>`).join('')}</tr></tbody></table></div>
      ${groups.length > PAGE_SIZES[0] ? `<div class="dtbl-foot" data-cod-brpager>${pagerHTML({ page: state.brPage, pageSize: state.size, total: groups.length, sizes: PAGE_SIZES })}</div>` : ''}
      ${branchListHTML(base)}`
        : `<div class="ihint">${esc(rp('empty'))}</div>`}`);
}
const NUM_KEYS = ['total', 'collected', 'remaining', 'overdue'];
function groupsOf(list, key) {
    const none = key === 'operator' ? NO_OPERATOR : NO_REGION;
    return (list || []).filter((g) => g.total).map((g) => ({
        key, id: g.item ? String(g.item.id) : '',
        label: g.item ? (key === 'region' ? regionShort(g.item.name) : g.item.name) : none,
        total: g.total || 0, collected: g.collected || 0, remaining: g.remaining || 0, overdue: g.overdue || 0, awaiting: g.awaiting || 0,
        byStatus: (g.by_status || []).filter((x) => x.item && x.count).map((x) => ({ code: statusById(x.item.id).code, id: x.item.id, count: x.count })),
    })).sort((a, b) => (a.id === '') - (b.id === '') || b.total - a.total || a.label.localeCompare(b.label, 'ru'));
}
const groupTotal = (groups) => Object.fromEntries(NUM_KEYS.map((k) => [k, groups.reduce((s, g) => s + g[k], 0)]));
const REP_TABLES = [['operator', 'sec.operators', 'branches.col.operator', 2], ['region', 'sec.regions', 'col.region', 3]];
const whenLoaded = (s) => new Promise((done) => {
    const tick = (left) => (!s || s.data || s.error || left <= 0 ? done() : setTimeout(() => tick(left - 1), 40));
    tick(150);
});
const GROUP_ROWS = ['created', 'assigned', 'collecting', 'collected', 'oc'];
const groupCardsOf = (key, id) => {
    const filter = and(tabFilter(), 'inactive eq false', whoFilter(key, id));
    return loadOnce(`g|${filter}`, async () => {
        const items = [];
        for (let skip = 0;; skip += 100) {
            const page = await apiGet(`/cod/report/items?${listQuery({ filter, top: 100, skip, orderBy: 'institution/name' })}`);
            items.push(...(page.items || []));
            if (!(page.items || []).length || items.length >= totalOf(page, items.length))
                break;
        }
        return { items };
    });
};
const tally = (cards) => {
    const done = cards.filter((n) => n.status === 'collected' || n.status === 'oc').length;
    return { total: cards.length, collected: done, remaining: cards.length - done, overdue: cards.filter((n) => n.flags.overdue).length };
};
function groupTableHTML([key, titleKey, firstKey, idx], groups) {
    const cols = [{ key: 'name', label: rp(firstKey) }, ...NUM_KEYS.map((k) => ({ key: k, label: rp(`col.${k}`), num: true }))];
    const numText = (v, k) => (v ? `<span class="${{ overdue: 'cod-late-n', collected: 'cod-n-ok', remaining: 'cod-n-left' }[k] || ''}">${v}</span>` : '<span class="muted">—</span>');
    const nums = (t) => NUM_KEYS.map((k) => `<td class="num">${numText(t[k], k)}</td>`).join('');
    const caret = (open, slot, label) => `<button type="button" class="cod-caret${open ? ' open' : ''}" data-cod-gopen="${esc(slot)}" aria-expanded="${open}" aria-label="${esc(label)}"></button>`;
    const cardRow = (n, lvl, slot) => `<tr data-rk="${esc(`${slot}|${n.id}`)}" class="cod-grp-card"><td><span class="cod-br-in" style="--lvl:${lvl}"><span class="cod-caret-gap"></span><button type="button" class="cod-link" data-cod-node="${esc(n.key)}">${esc(n.name)}</button></span></td>
    <td colspan="3">${statusCellHTML(n)}</td><td class="num">${daysHTML(n.days)}</td></tr>`;
    const children = (g) => {
        const s = groupCardsOf(key, g.id);
        if (s.error)
            return `<tr data-rk="${esc(`${key}|${g.id}|wait`)}"><td colspan="5"><span class="cod-br-in" style="--lvl:1">${loadErrorHTML(s.error, { retryAttr: 'data-cod-rep-retry' })}</span></td></tr>`;
        if (!s.data)
            return `<tr data-rk="${esc(`${key}|${g.id}|wait`)}"><td colspan="5"><span class="cod-br-in muted" style="--lvl:1">${esc(rp('loading'))}</span></td></tr>`;
        const cards = (s.data.items || []).map(repRow);
        const sets = [...GROUP_ROWS.map((code) => [code, statusOf(code).name, cards.filter((n) => n.status === code)]),
            ['awaiting', rp('st.awaiting'), cards.filter((n) => n.awaiting)]].filter(([, , list]) => list.length);
        return sets.map(([code, label, list]) => {
            const slot = `${key}|${g.id}|${code}`;
            const open = state.repOpen.has(slot);
            const mark = code === 'awaiting' ? chipHTML(label, { tone: 'rose', ring: true, dot: true }) : statusChip({ status: code });
            const head = `<tr data-rk="${esc(slot)}" class="cod-grp-st" data-cod-gopen="${esc(slot)}"><td><span class="cod-br-in" style="--lvl:1">${caret(open, slot, label)}${mark}</span></td>${nums(tally(list))}</tr>`;
            return open ? head + list.map((n) => cardRow(n, 2, slot)).join('') : head;
        }).join('');
    };
    const row = (g) => {
        const slot = `${key}|${g.id}`;
        const open = state.repOpen.has(slot);
        const main = `<tr data-rk="${esc(slot)}" class="cod-grp-row${open ? ' on' : ''}" data-cod-gopen="${esc(slot)}"><td><span class="cod-br-in" style="--lvl:0">${caret(open, slot, g.label)}<span class="cod-grp-name">${esc(g.label)}</span></span></td>${nums(g)}</tr>`;
        return open ? main + children(g) : main;
    };
    const sumRow = `<tr class="cod-tbl-sum"><td><b>${esc(rp('total'))}</b></td>${nums(groupTotal(groups))}</tr>`;
    const t = groupTotal(groups);
    const summary = [countOf(groups.filter((g) => g.id).length, key), t.overdue ? rp('sec.overdue', { n: t.overdue }) : ''].filter(Boolean).join(' · ');
    return repSec.section(key === 'operator' ? 'operators' : 'regions', idx, key === 'operator' ? 'blue' : 'green', rp(titleKey), summary, groups.length ? `<div class="cod-tbl-scroll dtbl-plate" data-cod-rtbl="${key}"><table class="itbl dtbl-grid cod-rep-tbl"><colgroup><col>${NUM_KEYS.map(() => '<col class="cod-rep-num">').join('')}</colgroup>
    <thead><tr>${cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${groups.map(row).join('')}${sumRow}</tbody></table></div>` : `<div class="ihint">${esc(rp('empty'))}</div>`);
}
const lateFields = {
    name: { path: 'institution/name' }, region: { path: 'region/name' },
    operator: { path: 'operator/name' }, status: { path: 'status/name' },
    end: { kind: 'date', path: 'work_end' },
};
function lateTableHTML(l, s) {
    if (s.error)
        return loadErrorHTML(s.error, { retryAttr: 'data-cod-rep-retry' });
    if (!s.data)
        return skeletonHTML({ key: 'cod-late', cols: 3, rows: 3 });
    const rows = (s.data.items || []).map(repRow);
    const total = totalOf(s.data, rows.length);
    if (!rows.length && !hasFields(l.fields) && l.page === 1)
        return `<div class="ihint">${esc(rp('late.none'))}</div>`;
    const cols = [['name', translate('pages.cod.export.col.name'), ''], ['region', translate('pages.cod.export.col.region'), 'cod-late-c'],
        ['operator', translate('pages.cod.export.col.operator'), 'cod-late-op'], ['end', rp('late.col.end'), 'cod-late-c'],
        ['status', translate('pages.cod.export.col.status'), 'cod-late-st'], ['days', rp('late.col.days'), 'cod-late-d']];
    return `<div class="cod-list" data-cod-list="late">
    ${hasFields(l.fields) ? `<div>${countHTML(total, cardsWord(total))} <button class="btn btn-ghost btn-sm" data-clear-late>Сбросить фильтры</button></div>` : ''}
    <div class="cod-tbl-scroll dtbl-plate"><table class="itbl dtbl-grid cod-rep-tbl cod-late-tbl">
    <colgroup>${cols.map(([, , c]) => `<col${c ? ` class="${c}"` : ''}>`).join('')}</colgroup>
    <thead><tr>${cols.map(([k, label]) => `<th data-col="${k}" class="${k === 'days' ? 'num' : ''}">${esc(label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((n) => `<tr data-row="${esc(n.key)}" tabindex="0" title="${esc(rp('open'))}">${cols.map(([k]) => `<td class="${k === 'days' ? 'num' : ''}">${cardCell(k, n)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${total > state.size ? `<div class="dtbl-foot">${pagerHTML({ page: l.page, pageSize: state.size, total, sizes: PAGE_SIZES })}</div>` : ''}</div>`;
}
function reportHTML() {
    const base = tabFilter();
    const sTab = branchesOf(base);
    const head = reportHeader('report', { date: today(), filters: reportFilters('', { level: true }) });
    const wait = repWait(head, sTab);
    if (wait)
        return wait;
    const total = (sTab.data.summary || {}).total || 0;
    if (!total)
        return `<div class="imain cod-main">${head}<div class="iempty"><b>${esc(rp('empty'))}</b></div></div>`;
    const lateFilter = and(base, 'overdue eq true');
    const lateList = listOf('late', lateFilter, { key: 'work_end', dir: 'asc' });
    lateList.base = lateFilter;
    const lateState = pageOf(and(lateFilter, fieldConditions(lateFields, lateList.fields)), pageArgs(lateList));
    const overdue = (sTab.data.summary || {}).overdue || 0;
    const lateBody = lateTableHTML(lateList, lateState);
    return `<div class="imain cod-main">${head}
    ${branchesHTML(and(base, 'inactive eq false', pickFilter()))}
    <div class="cod-rep-grid">
      ${groupTableHTML(REP_TABLES[0], groupsOf(sTab.data.by_operator, 'operator'))}
      ${groupTableHTML(REP_TABLES[1], groupsOf(sTab.data.by_region, 'region'))}
    </div>
    ${repSec.section('late', 4, 'amber', rp('sec.late'), overdue ? countOf(overdue, 'card') : '', lateBody)}
  </div>`;
}
const higherCols = () => [
    { key: 'name', label: 'pages.cod.rep.higher.col.name', width: 280, sort: 'institution/name' },
    { key: 'status', label: 'pages.cod.rep.higher.col.status', width: 190, sort: 'status/name' },
    { key: 'subs', label: 'pages.cod.rep.higher.col.subs', width: 210 },
    { key: 'opName', label: 'pages.cod.rep.higher.col.opName', width: 140 },
    { key: 'opContacts', label: 'pages.cod.rep.higher.col.opContacts', width: 160 },
    { key: 'exName', label: 'pages.cod.rep.higher.col.exName', width: 140 },
    { key: 'exContacts', label: 'pages.cod.rep.higher.col.exContacts', width: 160 },
    { key: 'problem', label: 'pages.cod.rep.higher.col.problem', width: 260 },
].map((c) => ({ ...c, label: translate(c.label) }));
const higherLayout = () => tableLayout('inside.cod.higher.v2.columns', higherCols());
const subordinatesOf = (id) => loadOnce(`sub|${id}`, () => apiGet(`/cod/report/items/${id}/subordinates`));
const canEditProblem = (n) => isAdmin() || (hasRole(ROLE_BITS.cod) && n.operatorId != null && n.operatorId === session.state.userId);
function higherRows(rows) {
    const out = [];
    rows.forEach((n) => {
        out.push({ ...n, edit: `${n.id}` });
        if (!state.hiOpen.has(n.id))
            return;
        const s = subordinatesOf(n.id);
        if (s.error || !s.data) {
            out.push({ stub: true, key: `stub${n.id}`, id: n.id, error: s.error });
            return;
        }
        (s.data.items || []).map(repRow).forEach((x) => out.push({ ...x, sub: true, edit: `${n.id}/${x.id}` }));
    });
    return out;
}
function higherTableHTML(rows, start) {
    const t = (text, cls = '') => `<span class="cod-cell ${cls}" title="${esc(text)}">${esc(text)}</span>`;
    const dash = '<span class="muted">—</span>';
    const contacts = (...v) => { const s = v.filter(Boolean).join(' · '); return s ? t(s, 'cod-wrap') : dash; };
    const problemCell = (n) => {
        if (state.hiEdit === n.edit) {
            return `<span class="cod-prob-edit"><textarea class="input" rows="2" data-cod-prob-text placeholder="${esc(rp('problem.placeholder'))}">${esc(n.problem)}</textarea>
        <span class="cod-prob-act"><button type="button" class="btn btn-ok btn-sm" data-cod-prob-save="${n.id}">${esc(rp('problem.save'))}</button><button type="button" class="btn btn-ghost btn-sm" data-cod-prob-cancel>${esc(rp('problem.cancel'))}</button></span></span>`;
        }
        const who = n.problem && (n.problemBy || n.problemAt) ? `<span class="cod-prob-by">${esc([n.problemBy, n.problemAt ? fmtDateTime(n.problemAt) : ''].filter(Boolean).join(', '))}</span>` : '';
        const text = n.problem ? `<span class="cod-prob-text">${t(n.problem, 'cod-clamp')}${who}</span>` : `<span class="muted">${esc(rp('problem.none'))}</span>`;
        return canEditProblem(n) ? `<span class="cod-prob">${text}<button type="button" class="btn btn-ghost btn-sm cod-prob-btn" data-cod-prob="${esc(n.edit)}" title="${esc(rp('problem.edit'))}" aria-label="${esc(rp('problem.edit'))}">✎</button></span>` : text;
    };
    const cell = (c, n) => {
        if (n.stub)
            return c.key === 'name' ? (n.error ? `<span class="muted">${esc(rp('loadFailed'))}</span>` : `<span class="muted">${esc(rp('loading'))}</span>`) : '';
        if (c.key === 'name')
            return n.sub ? `<span class="cod-cell cod-clamp cod-hi-sub" title="${esc(n.name)}">↳ ${esc(n.name)}</span>` : `<b class="cod-cell cod-clamp" title="${esc(n.name)}">${esc(n.name)}</b>`;
        if (c.key === 'status')
            return `<span class="cod-cell-chips">${statusCellHTML(n)}${n.flags.overdue ? chipHTML(`${n.days} дн.`, { tone: 'rose', ring: true, dot: true }) : ''}</span>`;
        if (c.key === 'subs') {
            if (n.sub || !n.subsTotal)
                return dash;
            const open = state.hiOpen.has(n.id);
            return `<button type="button" class="cod-hi-subs" data-cod-hsubs="${n.id}" aria-expanded="${open}"${n.subsPending ? '' : ' disabled'}><span class="cod-caret${open ? ' open' : ''}"></span>${esc(rp('higher.subs', { n: n.subsPending, m: n.subsTotal }))}</button>`;
        }
        if (c.key === 'opName')
            return n.opName ? t(n.opName, 'cod-wrap') : dash;
        if (c.key === 'opContacts')
            return contacts(n.opPhone, n.opEmail);
        if (c.key === 'exName')
            return n.exName ? t(n.exName, 'cod-wrap') : dash;
        if (c.key === 'exContacts')
            return contacts(n.exPhone, n.exEmail);
        return problemCell(n);
    };
    const lay = higherLayout();
    const cols = layoutColumns(lay);
    return `<div class="dtbl-box cod-dtbl" ${layoutBoxAttrs(lay)}>${tableHeadHTML({ cols, widths: lay.widths, sort: state.hi.sort })}
    <div class="dtbl-viewport"><div class="cod-dtbl-rows">${tableRowsHTML({ cols, widths: lay.widths, rows: higherRows(rows), startIndex: start, cell, rowKey: (n) => n.key })}</div></div></div>`;
}
const HIGHER_BASE = 'object_name eq null and is_listed eq true and superior_listed eq false';
function higherFilter() {
    const h = state.hi;
    const q = h.q.trim() ? `contains(tolower(institution/name),'${odataText(h.q)}') or contains(tolower(problem),'${odataText(h.q)}')` : '';
    const st = h.status === 'continues' ? 'collect_continues eq true' : h.status === 'awaiting' ? BR_STATUS.awaiting : h.status ? `status_id eq ${statusOf(h.status).id}` : '';
    return and(repFilter(), HIGHER_BASE, q, st);
}
function higherHTML() {
    const h = state.hi;
    const scope = and(repFilter(), HIGHER_BASE);
    const sum = summaryOf(scope);
    const awaiting = summaryOf(and(scope, BR_STATUS.awaiting));
    const page = pageOf(higherFilter(), { top: state.size, skip: (h.page - 1) * state.size, orderBy: orderByOf(h.sort) });
    const search = `<input class="input cod-search" data-cod-hq placeholder="${esc(rp('higher.search'))}" aria-label="${esc(rp('higher.search'))}" value="${esc(h.q)}">`;
    const head = reportHeader('higher', { date: today(), filters: reportFilters(search) });
    const wait = repWait(head, sum, awaiting);
    if (wait)
        return wait;
    const counts = countsOf(sum.data);
    const total = page.data ? (((page.data.metadata || {}).pagination || {}).total_count ?? 0) : 0;
    const rows = page.data ? (page.data.items || []).map(repRow) : [];
    const tile = (code, label, v, tone) => `<button type="button" class="cod-kpi cod-kpi-${tone} ${h.status === code ? 'on' : ''}" data-cod-hs="${code}"><span>${esc(label)}</span><b>${v}</b></button>`;
    const body = page.error ? loadErrorHTML(page.error, { retryAttr: 'data-cod-rep-retry' })
        : !page.data ? skeletonHTML({ key: 'cod-higher', cols: 6, rows: 8 })
            : rows.length ? `<div class="cod-higher" data-cod-higher>${countHTML(total, plural(total, rp('inst.one'), rp('inst.few'), rp('inst.many')))}${higherTableHTML(rows, (h.page - 1) * state.size)}
      <div class="dtbl-foot ifoot cod-pager">${pagerHTML({ page: h.page, pageSize: state.size, total, sizes: PAGE_SIZES })}</div></div>`
                : `<div class="iempty"><b>Ничего не нашлось</b><span>Под эти условия не подходит ни одно учреждение.</span><div style="margin-top:10px"><button class="btn btn-ghost btn-sm" data-cod-hreset>Сбросить</button></div></div>`;
    return `<div class="imain cod-main cod-fill">
    ${head}
    ${hiSec.section('kpis', 1, 'teal', rp('sec.kpis'), '', `<div class="cod-kpis cod-kpis-row">
      ${tile('', 'В перечне', sum.data.total, 'slate')}${tile('assigned', 'Назначена', counts.assigned || 0, 'slate')}
      ${tile('collecting', 'Сбор документов', counts.collecting || 0, 'amber')}${tile('awaiting', rp('st.awaiting'), awaiting.data.total || 0, 'rose')}
      ${tile('continues', 'Карточка ОЦ, сбор продолжается', sum.data.collect_continues, 'teal')}
    </div>`)}
    ${hiSec.section('list', 2, 'blue', rp('sec.list'), page.data ? countOf(total, 'inst') : '', `<div class="cod-official-title" title="В отчёт попадают учреждения, по которым сбор не завершён: «Назначена», «Сбор документов», а также «Создана карточка ОЦ» с признаком «Сбор документов продолжается». Не активные не входят.">Перечень учреждений, не предоставляющих документацию по контракту на инвентаризацию и оценку имущества</div>
      ${body}`, { cls: 'cod-official' })}
  </div>`;
}
function bindTip(root) {
    let tip = document.querySelector('.cod-tip');
    if (!tip) {
        tip = document.createElement('div');
        tip.className = 'cod-tip';
        tip.hidden = true;
        document.body.appendChild(tip);
    }
    root.querySelectorAll('[data-tip]').forEach((el) => {
        el.onpointerenter = () => { tip.textContent = el.dataset.tip; tip.hidden = false; };
        el.onpointermove = (e) => {
            const w = tip.offsetWidth;
            tip.style.left = `${Math.min(innerWidth - w - 8, e.clientX + 12)}px`;
            tip.style.top = `${e.clientY + 16}px`;
        };
        el.onpointerleave = () => { tip.hidden = true; };
    });
}
function modal(title, body, okLabel, onOk, { wide = false, onMount: extra = null } = {}) {
    openModal(`<div class="modal-head">${esc(title)}</div><div class="modal-body">${body}<div class="modal-err" data-modal-err hidden></div></div>
    <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>Отмена</button>${okLabel ? `<button class="btn btn-ok" data-modal-ok>${esc(okLabel)}</button>` : ''}</div>`, {
        dismiss: (close) => close(),
        onMount(back, close) {
            if (wide)
                back.querySelector('.modal').classList.add('cod-modal-wide');
            back.querySelector('[data-modal-cancel]').onclick = close;
            const ok = back.querySelector('[data-modal-ok]');
            const answer = (err) => {
                if (err) {
                    const e = back.querySelector('[data-modal-err]');
                    e.textContent = err;
                    e.hidden = false;
                    return;
                }
                close();
            };
            if (ok)
                ok.onclick = () => {
                    const res = onOk(back);
                    if (res && typeof res.then === 'function') {
                        ok.disabled = true;
                        res.then(answer, () => answer(null)).finally(() => { ok.disabled = false; });
                        return;
                    }
                    answer(res);
                };
            const kind = back.querySelector('[data-oc-kind]');
            if (kind)
                kind.onchange = () => { back.querySelector('[data-oc-type]').innerHTML = ocTypeOptions(kind.value); };
            const first = back.querySelector('select, input:not([type=checkbox]):not([readonly]), textarea');
            if (first)
                first.focus();
            if (extra)
                extra(back);
        },
    });
}
function bindPlace(root, onSup, initial = null) {
    const sc = { $: (q) => root.querySelector(q), $$: (q) => [...root.querySelectorAll(q)] };
    const box = root.querySelector('[data-ni-sup]');
    const loc = (k) => root.querySelector(`[data-ni-loc="${k}"]`);
    const opts = (list, empty, value) => `<option value="">${esc(empty)}</option>${list.map((x) => `<option value="${x.id}" ${String(x.id) === String(value) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}`;
    function fill(level, value) {
        if (level === 'region')
            loc('region').innerHTML = opts(locRegions(), 'Не указана', value);
        const r = loc('region').value;
        if (level !== 'city')
            loc('district').innerHTML = opts(r ? locDistricts(+r) : [], r ? 'Не указан' : 'Сначала область', level === 'district' ? value : '');
        const d = loc('district').value;
        loc('city').innerHTML = opts(d ? locCities(+d) : [], d ? 'Не указан' : 'Сначала район', level === 'city' ? value : '');
    }
    if (box) {
        const placeholder = box.querySelector('.ipick-empty') ? box.querySelector('.ipick-empty').textContent.trim() : 'Нет — верхний уровень';
        const redraw = () => { box.innerHTML = institutionFieldHTML('codSuperior', undefined, { placeholder, clearLabel: 'Нет — верхний уровень' }); bindTree(); };
        const bindTree = () => bindInstitutionField(sc, 'codSuperior', (id) => {
            const sup = id ? dictNode(id) : null;
            if (sup && sup.region)
                fill('region', sup.region.id);
            if (onSup)
                onSup(sup);
            redraw();
        }, redraw);
        ensureInstitutions().then(redraw);
        bindTree();
    }
    const preset = (p) => {
        fill('region', p.regionId || '');
        if (p.districtId)
            fill('district', p.districtId);
        if (p.cityId)
            fill('city', p.cityId);
    };
    const current = () => ({ regionId: loc('region').value, districtId: loc('district').value, cityId: loc('city').value });
    loc('region').onchange = () => fill('district', '');
    loc('district').onchange = () => fill('city', '');
    preset(initial || {});
    const refill = () => { const c = current(); preset(c.regionId ? c : initial || {}); };
    ensureLocation(refill, 'cod-place').then(refill);
    return () => {
        const id = (k) => (loc(k).value ? +loc(k).value : null);
        if (!id('region'))
            return null;
        return {
            regionId: id('region'), districtId: id('district'), cityId: id('city'),
            label: ['region', 'district', 'city'].map((k) => (loc(k).value ? loc(k).selectedOptions[0].textContent : '')).filter(Boolean).join(' · '),
        };
    };
}
export function mountCod(host) {
    const scope = host.scope;
    let alive = true;
    let readPlace = () => null;
    function viewerDelete() {
        scope.$$('[data-varchive]').forEach((b) => {
            b.title = 'Удалить документ';
            b.setAttribute('aria-label', 'Удалить документ');
            b.onclick = (ev) => { ev.stopPropagation(); deleteDoc(current(), b.dataset.varchive); };
        });
    }
    const docOf = (e, id) => e.card.docs.find((d) => String(d.id) === String(id));
    async function moveDoc(e, id, type) {
        const d = docOf(e, id);
        if (!d || !type || d.type === type)
            return;
        if (typeRefuses(type, [{ name: d.fileName }])) {
            host.toast(translate('attach.pdfOnlyKindMove'), 'warn');
            return;
        }
        try {
            await patchDocument(id, { kindId: docType(type).kindId, typeName: docType(type).name });
            host.toast(`«${d.name}» → ${docType(type).name}`, 'ok');
        }
        catch (err) {
            fail('Тип не изменён')(err);
        }
        loadView(e.card.key, true);
    }
    function moveDocDialog(e, id) {
        const d = docOf(e, id);
        if (!d)
            return;
        const opts = DOC_TYPES.map((t) => typeOption(t, d.type, [{ name: d.fileName }], translate('attach.pdfOnlyKindMove'))).join('');
        modal('Сменить тип документа', `<div class="cod-up"><div class="cod-up-chip"><span class="cod-doc-ico" aria-hidden="true"></span><span class="ell">${esc(d.name)}</span></div>
      <div class="cod-up-sel"><label class="ifield"><span>Тип документа *</span><select class="select" data-mv-type>${opts}</select></label></div></div>`, 'Переместить', (back) => moveDoc(e, id, back.querySelector('[data-mv-type]').value));
    }
    async function deleteNode(e) {
        const n = e.card;
        const block = deleteBlock(e);
        if (block) {
            host.toast(block, 'warn');
            return;
        }
        const ok = await confirmDialog({ title: cs('head.deleteTitle', { name: n.name }), text: cs(n.kind === 'obj' ? 'head.deleteObj' : 'head.deleteInst'), okLabel: cs('head.delete'), danger: true });
        if (!ok)
            return;
        const t = byKey(n.key);
        const parent = t ? t.parentKey : null;
        try {
            await apiDelete(n.kind === 'obj' ? `/cod/nodes/${encodeURIComponent(n.id)}` : `/institutions/${encodeURIComponent(n.instId)}`);
            data.views.delete(String(n.key));
            data.byKey.delete(String(n.key));
            data.roots = data.roots.filter((r) => r.key !== n.key);
            state.selected = null;
            try {
                localStorage.removeItem(LAST_KEY);
            }
            catch { }
            host.toast(cs('head.deleted', { name: n.name }), 'ok');
            loadTree();
            if (parent) {
                state.tab = 'general';
                goTo('card', parent);
            }
            else
                goTo('list');
        }
        catch (err) {
            fail(cs('head.deleteFailed'))(err);
        }
    }
    async function deleteDoc(e, id) {
        const d = docOf(e, id);
        if (!d)
            return;
        const ok = await confirmDialog({ title: 'Удалить документ?', text: `«${d.name}» удалится вместе с файлом. Если документ уже привязан к карточке ОЦ, сервер не даст его удалить.`, okLabel: 'Удалить', danger: true });
        if (!ok)
            return;
        try {
            await apiDelete(`/documents/${encodeURIComponent(id)}`);
            if (viewerUi.viewerDoc && String(viewerUi.viewerDoc.id) === String(id)) {
                viewerUi.viewerDoc = null;
                viewerUi.viewer = null;
            }
            host.toast('Документ удалён', 'ok');
            loadView(e.card.key, true);
        }
        catch (err) {
            fail('Документ не удалён')(err);
        }
    }
    function pickFiles(e, type) {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = type ? acceptFor(docType(type).kindId, docType(type).name) : acceptFor(null);
        input.onchange = () => {
            const files = [...input.files];
            if (!files.length)
                return;
            if (type)
                addDocs(e.card.key, files.map((f) => ({ f, type })));
            else
                uploadDialog(e, files);
        };
        input.click();
    }
    function guessType(name) {
        const x = name.toLowerCase().replace(/ё/g, 'е');
        if (/тех.?паспорт|т\/п|тп[\s_.-]/.test(x))
            return /\bтс\b|авто|машин|трактор|транспорт/.test(x) ? 'tpVehicle' : 'tpEstate';
        if (/гос.?акт|госакт|\bакт\b/.test(x))
            return 'act';
        if (/пуд/.test(x))
            return 'pud';
        if (/опис/.test(x))
            return 'inventory';
        if (/реестр/.test(x))
            return 'register';
        if (/письм/.test(x))
            return 'letters';
        return '';
    }
    function uploadDialog(e, files) {
        const n = e.card;
        const typeOpts = (v, list) => `<option value="">Выберите тип</option>${DOC_TYPES.map((t) => typeOption(t, v, list, translate('attach.pdfOnlyKind'))).join('')}`;
        const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} МБ` : `${Math.max(1, Math.round(b / 1024))} КБ`);
        const many = files.length > 1;
        const rows = files.map((f, i) => {
            const g = typeRefuses(guessType(f.name), [f]) ? '' : guessType(f.name);
            return `<div class="cod-up-file">
        <div class="cod-up-chip">${formatBadgeHTML(f.name, f.type) || '<span class="cod-doc-ico" aria-hidden="true"></span>'}<span class="ell" title="${esc(f.name)}">${esc(f.name)}</span><span class="muted">${size(f.size)}</span><span class="cod-up-ok">✓ прикреплён</span></div>
        <div class="cod-up-sel"><label class="ifield"><span>Тип документа *${g ? ' <i class="cod-up-guess">по имени файла</i>' : ''}</span><select class="select" data-up-type="${i}">${typeOpts(g, [f])}</select></label>
</div></div>`;
        }).join('');
        const all = many ? `<div class="cod-up-all"><span class="muted">Всем файлам:</span>
        <select class="select" data-up-all-type>${typeOpts('', files)}</select>
</div>` : '';
        const body = `<div class="cod-up">${all}${rows}</div>`;
        modal(many ? `Загрузить документы: ${files.length}` : 'Загрузить документ', body, 'Загрузить', (back) => {
            const types = files.map((_, i) => back.querySelector(`[data-up-type="${i}"]`).value);
            if (types.some((t) => !t))
                return 'Укажите тип для каждого файла';
            const refused = files.map((f, i) => formatRefusal(f, types[i])).find(Boolean);
            if (refused)
                return refused;
            return addDocs(n.key, files.map((f, i) => ({ f, type: types[i] })));
        }, { onMount: (back) => {
                const at = back.querySelector('[data-up-all-type]');
                if (at)
                    at.onchange = () => { if (at.value)
                        back.querySelectorAll('[data-up-type]').forEach((x) => { x.value = at.value; }); };
            } });
    }
    repaint = () => { if (alive)
        schedule(); };
    let recCache = null;
    const vctx = {
        host, scope, ui: viewerUi, toast: host.toast, resetViewer,
        get route() { return { ...parse(), rest: [], ocId: null }; },
        get view() { return 'oc'; },
        get tab() { return 'general'; },
        get oi() { return null; },
        get rec() {
            const e = current();
            const docs = e ? viewerDocs(e) : [];
            if (!recCache || recCache.entry !== e || recCache.rec.docs.length !== docs.length)
                recCache = { entry: e, rec: { id: `cod-${state.selected || 0}`, docs, oi: [], scopeLabel: e && e.card.kind === 'obj' ? 'Объект' : 'Учр.', docsTitle: e ? `Документы: ${e.card.name}` : '', noPhotos: true } };
            return recCache.rec;
        },
        navigate: () => { },
        render: () => render(),
        renderViewer: () => { rememberScreen(); if (!repaintViewer(vctx, () => { bindViewer(vctx); bindSplitPanes(vctx); viewerDelete(); }))
            render(); },
    };
    state.vctx = vctx;
    bindViewerHotkeys(vctx);
    const current = () => { const e = state.selected ? data.views.get(state.selected) : null; return e && e.card ? e : null; };
    const fail = (title) => (err) => { showFailure(err, { title, toast: host.toast }); return false; };
    let staleHit = false;
    async function write(key, fn, title) {
        try {
            const id = await ensureNodeId(key);
            const v = await fn(id);
            if (v)
                applyView(key, v);
            return true;
        }
        catch (err) {
            if (isStaleRecord(err)) {
                staleHit = true;
                staleNotice();
                loadView(key, true);
                return false;
            }
            return fail(title)(err);
        }
        finally {
            if (alive)
                render();
        }
    }
    function crumbs() {
        const base = [{ label: 'Главная', to: MENU_HREF }, { label: 'Учреждения', to: COD_HREF }];
        const e = current();
        if (state.view === 'builder' || state.view === 'myreports') {
            return [...base, { label: 'Отчёты', to: COD_HREF + '?view=report' }, { label: translate('pages.cod.bld.back'), to: COD_HREF + '?view=report' }, { label: builderCrumb(state.view), current: true }];
        }
        if (state.view === 'report' || state.view === 'higher') {
            return [...base, { label: 'Отчёты', to: COD_HREF + '?view=report' }, { label: state.view === 'report' ? 'Статус сбора документов' : 'Учреждения, не предоставившие документы', current: true }];
        }
        const inst = { label: 'Учреждения', to: COD_HREF };
        if (state.view === 'new')
            return [...base, inst, { label: state.form && state.form.fromCard ? translate('pages.cod.card.sub.newTitle') : 'Новое учреждение', current: true }];
        if (state.view === 'import')
            return [...base, inst, { label: 'Загрузка из файла', current: true }];
        if (state.view === 'card' && e) {
            return [...base, inst, ...pathOf(state.selected).slice(0, -1).map((x) => ({ label: x.name, to: `${COD_HREF}?node=${x.key}` })), { label: e.card.name, current: true }];
        }
        return [...base, { label: 'Учреждения', current: true }];
    }
    const LAST_KEY = 'inside.cod.last';
    function applyRoute() {
        const q = parse().query;
        if (q.tab)
            state.tab = q.tab;
        if (q.view === 'report' || q.view === 'higher' || q.view === 'import' || q.view === 'builder' || q.view === 'myreports') {
            state.view = q.view;
            return;
        }
        if (q.view === 'new') {
            if (!state.form)
                state.form = blankForm();
            state.view = 'new';
            return;
        }
        state.form = null;
        if (q.node) {
            const key = String(q.node);
            if (state.selected !== key) {
                resetAuditPage();
                resetAuditFilter();
                state.focus = null;
                state.noteTarget = null;
            }
            if (state.selected !== key && data.tree) {
                pane.expand(pathOf(key).slice(0, -1).map((p) => p.key));
                pane.remember(key);
            }
            state.selected = key;
            try {
                localStorage.setItem(LAST_KEY, key);
            }
            catch { }
            state.view = 'card';
            loadView(key);
            return;
        }
        let last = state.selected;
        try {
            last = last || localStorage.getItem(LAST_KEY);
        }
        catch { }
        const open = last && byKey(last) ? last : data.roots[0] && data.roots[0].key;
        if (open) {
            go(`${COD_HREF}?node=${encodeURIComponent(open)}&tab=${state.tab || 'general'}`, { replace: true });
            state.selected = String(open);
            state.view = 'card';
            if (data.tree) {
                pane.expand(pathOf(open).slice(0, -1).map((p) => p.key));
                pane.remember(open);
            }
            loadView(open);
            return;
        }
        state.view = 'list';
    }
    function goTo(view, node = null, tab = null) {
        if (view !== 'new')
            state.form = null;
        if (tab)
            state.tab = tab;
        const qs = [view && view !== 'list' && view !== 'card' ? `view=${view}` : '', node ? `node=${node}` : '', view === 'card' ? `tab=${state.tab}` : ''].filter(Boolean).join('&');
        go(COD_HREF + (qs ? '?' + qs : ''));
    }
    let lastScreen = '';
    let lastTreeSig = '';
    let pending = false;
    function schedule() {
        if (pending)
            return;
        pending = true;
        queueMicrotask(() => { if (pending && alive)
            render(); });
    }
    const treeSig = () => [byRegion ? 1 : 0, data.tree ? 1 : 0, data.treeError ? 1 : 0, JSON.stringify(state.f), state.filtOpen ? 1 : 0, slicesOpen ? 1 : 0, session.state.userId, operatorUsers().length,
        nodes().map((n) => `${n.key}:${n.name}:${n.status}:${n.parentKey ?? ''}:${n.flags.continues ? 1 : 0}${n.flags.overdue ? 1 : 0}${n.inactive ? 1 : 0}${n.confidential ? 1 : 0}${n.ready ? 1 : 0}:${n.operatorId ?? ''}:${n.operator ?? ''}:${n.region ?? ''}`).join('|')].join('#');
    function render() {
        pending = false;
        applyRoute();
        setActiveNav(state.view === 'report' || state.view === 'higher' || state.view === 'builder' || state.view === 'myreports' ? 'cod-reports' : 'cod');
        setCrumbs(crumbs());
        const e = current();
        const report = state.view === 'report' || state.view === 'higher' || state.view === 'builder' || state.view === 'myreports';
        if (state.view === 'card' && e && state.tab === 'docs') {
            const docs = viewerDocs(e);
            if (viewerUi.viewerClosed || !docs.length)
                viewerUi.viewer = null;
            else {
                if (!viewerUi.viewerDoc || !docs.some((d) => d.id === viewerUi.viewerDoc.id))
                    viewerUi.viewerDoc = { scope: 'oc', id: docs[0].id };
                if (!viewerUi.viewer)
                    viewerUi.viewer = { mode: 'doc' };
            }
            rememberScreen();
        }
        const body = state.view === 'builder' ? builderHTML(builderCtx()) : state.view === 'myreports' ? myReportsHTML(builderCtx())
            : state.view === 'report' ? reportHTML() : state.view === 'higher' ? higherHTML()
                : state.view === 'new' && state.form ? formHTML() : state.view === 'import' ? importHTML()
                    : state.view === 'card' ? cardHTML(state.selected) : overviewHTML();
        const screen = `${state.view}|${state.selected}|${state.tab}`;
        const was = scope.$('.cod-main');
        const top = was && screen === lastScreen ? was.scrollTop : 0;
        lastScreen = screen;
        const sig = report ? '' : treeSig();
        const picked = state.view === 'card' ? state.selected : null;
        let kept = !report && sig === lastTreeSig ? scope.$('[data-tpane="cod"]') : null;
        if (kept && !pane.canSelect(kept, picked))
            kept = null;
        lastTreeSig = sig;
        const had = kept && kept.contains(document.activeElement) ? document.activeElement : null;
        const tb = kept && kept.querySelector('[data-tp-body]');
        const tTop = tb ? tb.scrollTop : 0;
        scope.setHTML(`<div class="inst-page cod-page${report ? ' cod-wide-page' : ''}">${report ? '' : kept ? '<i data-keep></i>' : panelHTML()}${body}</div>`, kept);
        if (kept) {
            scope.$('[data-keep]')?.replaceWith(kept);
            if (tb)
                tb.scrollTop = tTop;
            pane.select(picked);
            had?.focus({ preventScroll: true });
        }
        const main = scope.$('.cod-main');
        if (main && top)
            main.scrollTop = top;
        if (treeLayer)
            scope.$('.cod-page')?.classList.add('cod-tree-open');
        fitDocScroll();
        bind();
        if (state.view === 'card' && e && state.tab === 'docs' && viewerDocs(e).some((vd) => !vd.file && !vd.fileLoad))
            loadDocFiles(viewerDocs(e)).then(() => { if (alive && vctx.ui.viewer)
                vctx.renderViewer(); });
        if (state.view === 'card' && e) {
            equipNotes(e);
            showFocus();
        }
        host.setDrawer(state.view === 'card' && e ? {
            key: 'cod:' + state.selected,
            count: () => (e.notes || []).length,
            html: () => {
                const list = e.notes || [];
                const pin = state.noteTarget ? `<div class="cod-note-pin">${esc(noteTargetPath(state.noteTarget))} <button type="button" class="btn btn-ghost btn-sm" data-cod-pin-off>×</button></div>` : '';
                return `<div class="cod-notes"><div class="cod-comment-new">${pin}<textarea class="input" data-cod-comment placeholder="Обзвон, договорённости с учреждением"></textarea><button class="btn btn-primary btn-sm" data-cod-comment-add>Добавить</button></div>
        ${list.length ? list.slice().reverse().map((c) => `<div class="cod-comment note-row"><div class="muted">${esc(c.who)} · ${esc(c.at)}</div>${noteTargetHTML('cod', c)}<div>${highlightMentions(c.text, c.mentions)}</div></div>`).join('') : '<div class="ihint">Заметок пока нет. Запишите итог звонка или договорённость.</div>'}</div>`;
            },
            bind: (sc) => {
                const nodeKey = state.selected;
                bindMentions(sc, {
                    cardId: () => entryOf(nodeKey).card?.id || byKey(nodeKey)?.nodeId || null,
                    fetchUsers: (id, q) => (id ? fetchCodMentionable(id, q) : Promise.resolve([])),
                    selector: '[data-cod-comment]',
                });
                sc.on('click', '[data-cod-pin-off]', () => { state.noteTarget = null; host.updateDrawer(); });
                sc.on('click', '[data-note-jump]', (ev, b) => {
                    const id = b.dataset.noteJump.split('|')[1];
                    const note = (e.notes || []).find((x) => String(x.id) === id);
                    if (note)
                        focusNote(note);
                });
                sc.on('click', '[data-cod-comment-add]', async (ev, add) => {
                    const box = sc.$('[data-cod-comment]');
                    const text = box.value.trim();
                    if (!text) {
                        box.focus();
                        return;
                    }
                    add.disabled = true;
                    const tg = state.noteTarget;
                    try {
                        const id = await ensureNodeId(e.card.key);
                        const body = { text, mentions: noteMentionIds(null, text), ...(tg ? { target: { block: tg.block, field: tg.field || null, block_label: tg.blockLabel, field_label: tg.fieldLabel || null } } : {}) };
                        e.notes = [...(e.notes || []), noteOf(await apiPost(`/cod/nodes/${id}/notes`, body))];
                        state.noteTarget = null;
                        host.updateDrawer();
                        if (alive)
                            render();
                    }
                    catch (err) {
                        showFailure(err, { title: 'Заметка не добавлена', fallback: 'Заметка не добавлена', toast: host.toast });
                        add.disabled = false;
                    }
                });
            },
        } : null);
    }
    const NOTE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8M8 12h5"/></svg>';
    function equipNotes(e) {
        const same = (a, b) => a && b && a.block === b.block && (a.field || null) === (b.field || null);
        collectNoteTargets(scope.root).forEach(({ label, target }) => {
            const mine = (e.notes || []).filter((n) => same(n.target, target));
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'note-target-add' + (mine.length ? ' has-notes' : '');
            const title = `${translate(mine.length ? 'notes.target.open' : 'notes.target.add')}: ${noteTargetPath(target)}`;
            b.title = title;
            b.setAttribute('aria-label', title);
            b.innerHTML = NOTE_ICON + (mine.length ? `<span>${mine.length}</span>` : '');
            b.onclick = (ev) => {
                ev.stopPropagation();
                if (mine.length) {
                    focusNote(mine[mine.length - 1]);
                    return;
                }
                state.noteTarget = target;
                toggleDrawer(true);
                host.updateDrawer();
                requestAnimationFrame(() => document.querySelector('[data-cod-comment]')?.focus());
            };
            label.append(b);
        });
    }
    function focusNote(note) {
        toggleDrawer(true);
        if (!note.target)
            return;
        state.focus = { target: note.target, shown: false };
        const tab = zoneTab(note.target);
        if (state.tab !== tab) {
            state.tab = tab;
            go(`${COD_HREF}?node=${state.selected}&tab=${tab}`, { replace: true });
            return;
        }
        showFocus();
    }
    function showFocus() {
        const f = state.focus;
        if (!f)
            return;
        if (!f.shown)
            cardSecs[state.tab]?.reveal(resolveNoteTarget(scope.root, f.target));
        if (revealNoteTarget(scope.root, f.target, { quiet: f.shown }))
            f.shown = true;
        else if (!f.shown) {
            host.toast(translate('notes.target.unavailable'), 'warn');
            state.focus = null;
        }
    }
    function invCtx(e) {
        return {
            ...invView(e), toast: host.toast, fail,
            repaint: () => render(), repaintKeep: () => withFocus(scope.root, render),
            openCard: (cardId) => gotoOc({ cardId, id: cardId }),
            openTab: (tab) => { state.tab = tab; go(`${COD_HREF}?node=${state.selected}&tab=${tab}`, { replace: true }); },
            openNodeAt: (nodeId, tab) => { const k = nodes().find((x) => x.nodeId === nodeId); if (k) {
                state.tab = tab;
                goTo('card', k.key, tab);
            } },
            openNodeById: (nodeId) => { const k = nodes().find((x) => x.nodeId === nodeId); if (k)
                openNode(k.key); },
            afterAllocate: () => { invalidateInventory(); render(); },
        };
    }
    let treeLayer;
    function closeTree() {
        treeLayer?.();
        treeLayer = null;
        scope.$('.cod-page')?.classList.remove('cod-tree-open');
    }
    function openNode(key) {
        if (!byKey(key) && !data.views.has(String(key))) {
            host.toast('Отчёт пока на примере данных — карточки этого учреждения нет', 'info');
            return;
        }
        state.tab = 'general';
        goTo('card', key);
    }
    async function saveProblem(id, text) {
        try {
            await apiPut(`/cod/nodes/${id}/problem`, { problem: text.trim() || null });
            state.hiEdit = null;
            forgetReports();
            host.toast(rp('problem.saved'), 'ok');
            render();
        }
        catch (e) {
            if (e && e.status === 403)
                host.toast(rp('problem.forbidden'), 'warn');
            else
                showFailure(e, { toast: host.toast, title: rp('problem.failed') });
        }
    }
    function setPageSize(n) {
        state.size = n;
        savePageSize(SIZE_KEY, n);
        state.hi.page = 1;
        Object.values(lists).forEach((l) => { l.page = 1; });
        render();
    }
    function fold(change, keyAttr = 'rk') {
        const y = window.scrollY;
        const carets = '.cod-caret';
        const own = (c) => { const h = c.closest('[data-cod-brcaret],[data-cod-gopen],[data-cod-hsubs]'); return h ? h.dataset.codBrcaret || h.dataset.codGopen || h.dataset.codHsubs : null; };
        const was = new Map(scope.$$(carets).map((c) => [own(c), c.classList.contains('open')]));
        foldRows(() => scope.$$(`[data-${keyAttr}]`).filter((r) => r.closest('tbody, .cod-dtbl-rows')), keyAttr, () => { change(); render(); window.scrollTo(0, y); });
        turnCarets(scope.$$(carets), (c) => was.get(own(c)));
    }
    function bind() {
        const $ = (q) => scope.$(q);
        const $$ = (q) => scope.$$(q);
        const on = (attr, fn) => $$(`[${attr}]`).forEach((b) => b.onclick = () => fn(current(), b));
        $$('[data-cod-path-more]').forEach((b) => { b.onclick = () => b.closest('.cod-path').classList.add('open'); });
        $$('[data-cod-node]').forEach((tr) => tr.onclick = (e) => { if (e.target.closest('[data-cod-caret]'))
            return; openNode(tr.dataset.codNode); });
        $$('[data-cod-tile]').forEach((b) => b.onclick = () => {
            const c = b.dataset.codTile;
            resetFilters();
            if (c === 'inactive')
                state.f.inactive = true;
            else if (c === 'overdue')
                state.f.overdue = true;
            else if (c)
                state.f.status = c;
            render();
        });
        $$('[data-cod-fs]').forEach((s) => s.onchange = () => { state.f[s.dataset.codFs] = s.value; render(); });
        $$('[data-cod-pill]').forEach((b) => b.onclick = () => { state.f[b.dataset.codPill] = !state.f[b.dataset.codPill]; render(); });
        $$('[data-cod-by-region]').forEach((b) => b.onclick = () => { byRegion = b.dataset.codByRegion === '1'; try {
            localStorage.setItem(BY_REGION_KEY, byRegion ? '1' : '0');
        }
        catch { } render(); });
        const filt = scope.$('[data-cod-filt]');
        if (filt)
            filt.ontoggle = () => { state.filtOpen = filt.open; };
        const sl = scope.$('[data-cod-slices]');
        if (sl)
            sl.ontoggle = () => { slicesOpen = sl.open; try {
                localStorage.setItem(SLICES_KEY, slicesOpen ? '1' : '0');
            }
            catch { } };
        $$('[data-cod-reset]').forEach((b) => b.onclick = (e) => { e.preventDefault(); resetFilters(); render(); });
        pane.bind(scope.root, {
            onSelect: (id) => { closeTree(); goTo('card', id); },
            onSearch: (text) => { state.f.q = text; withFocus(scope.root, render); },
        });
        on('data-cod-tree-retry', () => loadTree());
        on('data-cod-retry', () => { loadView(state.selected, true); render(); });
        on('data-cod-go', (_, b) => {
            if (b.getAttribute('aria-selected') === 'true')
                return;
            if (b.dataset.codGo === 'myreports')
                openMyReports();
            else
                goTo(b.dataset.codGo);
        });
        on('data-cod-export', (_, b) => host.toast(`Выгрузка в ${b.dataset.codExport} появится вместе с сервисом`, 'info'));
        on('data-cod-report-export', (_, b) => exportReport(b, host.toast));
        on('data-cod-tree-export', (_, b) => exportTree(b, host.toast));
        $$('[data-cod-rf]').forEach((s) => s.onchange = () => { state.rep[s.dataset.codRf] = s.value; state.hi.page = 1; state.brList = null; state.rep.pick = null; state.brInit = false; render(); });
        on('data-cod-rep-retry', () => { forgetReports(); render(); });
        $$('[data-cod-drill]').forEach((b) => b.onclick = (e) => {
            e.stopPropagation();
            const p = new URLSearchParams(b.dataset.codDrill);
            resetFilters();
            if (p.get('operator'))
                state.f.operator = p.get('operator');
            if (p.get('region'))
                state.f.region = p.get('region');
            if (p.get('status'))
                state.f.status = p.get('status');
            if (p.get('overdue'))
                state.f.overdue = true;
            if (p.get('inactive'))
                state.f.inactive = true;
            state.filtOpen = true;
            goTo('list');
        });
        bindTip(scope.root);
        const hq = scope.$('[data-cod-hq]');
        if (hq)
            hq.oninput = () => { state.hi.q = hq.value; state.hi.page = 1; withFocus(scope.root, render, { keepValue: true }); };
        $$('[data-cod-hs]').forEach((b) => b.onclick = () => { state.hi.status = state.hi.status === b.dataset.codHs ? '' : b.dataset.codHs; state.hi.page = 1; render(); });
        on('data-cod-hreset', () => { state.hi = { ...state.hi, q: '', status: '', page: 1 }; render(); });
        if (state.view === 'higher') {
            $$('.cod-dtbl [data-row]').forEach((r) => r.onclick = (e) => { if (e.target.closest('button, textarea') || r.dataset.row.startsWith('stub'))
                return; openNode(r.dataset.row); });
            $$('[data-cod-hsubs]').forEach((b) => b.onclick = () => {
                const id = +b.dataset.codHsubs;
                const opening = !state.hiOpen.has(id);
                whenLoaded(opening ? subordinatesOf(id) : null).then(() => fold(() => {
                    if (opening)
                        state.hiOpen.add(id);
                    else
                        state.hiOpen.delete(id);
                }, 'row'));
            });
            $$('[data-cod-prob]').forEach((b) => b.onclick = () => { state.hiEdit = b.dataset.codProb; render(); scope.$('[data-cod-prob-text]')?.focus(); });
            on('data-cod-prob-cancel', () => { state.hiEdit = null; render(); });
            $$('[data-cod-prob-save]').forEach((b) => b.onclick = () => saveProblem(+b.dataset.codProbSave, b.closest('.cod-prob-edit')?.querySelector('[data-cod-prob-text]')?.value ?? ''));
            bindTableLayout(scope.$('.cod-dtbl'), higherLayout(), { onOrder: () => render() });
            bindListControls(scope.$('[data-cod-higher]'), {
                sort: state.hi.sort,
                onSort: (sort) => { state.hi.sort = sort; state.hi.page = 1; render(); },
                onPage: (n) => { state.hi.page = n; render(); },
                onSize: setPageSize,
            });
        }
        $$('[data-cod-rpick]').forEach((b) => b.onclick = () => { state.rep.pick = null; state.brInit = false; render(); });
        $$('[data-cod-brst]').forEach((b) => b.onclick = () => {
            const k = b.dataset.codBrst;
            state.brStatus = state.brStatus === k ? '' : k;
            state.brPage = 1;
            state.brList = null;
            state.brInit = false;
            render();
        });
        $$('[data-cod-brcaret]').forEach((b) => b.onclick = (e) => {
            e.stopPropagation();
            const id = +b.dataset.codBrcaret;
            fold(() => { if (state.brOpen.has(id))
                state.brOpen.delete(id);
            else
                state.brOpen.add(id); });
        });
        $$('[data-cod-brall]').forEach((b) => b.onclick = (e) => {
            e.stopPropagation();
            const s = branchesOf(and(tabFilter(), 'inactive eq false', pickFilter(), statusPart()));
            fold(() => { state.brOpen = new Set(b.dataset.codBrall && s.data ? (s.data.items || []).map((i) => i.parent_id).filter((x) => x != null) : []); });
        });
        $$('[data-cod-brlist]').forEach((b) => b.onclick = (e) => {
            e.stopPropagation();
            const [id, key, ...rest] = b.dataset.codBrlist.split('|');
            const same = state.brList && state.brList.id === +id;
            state.brList = id && !same ? { id: +id, key, name: rest.join('|') } : null;
            render();
        });
        on('data-cod-brexport', () => exportBranch(host.toast));
        $$('[data-cod-brsection]').forEach((b) => b.onclick = () => {
            const key = b.dataset.codBrsection;
            goTo('card', key, (byKey(key) || {}).kind === 'obj' ? 'general' : 'subs');
        });
        $$('[data-cod-ocgo]').forEach((b) => b.onclick = (e) => {
            e.stopPropagation();
            const cards = b.dataset.codOcgo.split('|').map((x) => { const [id, eni] = x.split('~'); return { cardId: +id, id: eni }; });
            if (cards.length === 1) {
                gotoOc(cards[0]);
                return;
            }
            modal(rp('oc.pick'), `<div class="cod-oc-pick">${cards.map((c, i) => `<button type="button" class="btn btn-ghost btn-sm" data-cod-ocpick="${i}">${esc(c.id)} →</button>`).join('')}</div>`, null, null, {
                onMount: (back) => back.querySelectorAll('[data-cod-ocpick]').forEach((x) => x.onclick = () => { back.querySelector('[data-modal-cancel]').click(); gotoOc(cards[+x.dataset.codOcpick]); }),
            });
        });
        const brBox = scope.$('[data-cod-brtbl]');
        bindTableLayout(brBox, branchLayout(), { onOrder: () => render() });
        bindListControls(brBox, { sort: state.brSort, onSort: (sort) => { state.brSort = sort; render(); } });
        $$('[data-cod-gopen]').forEach((el) => el.onclick = (e) => {
            if (e.target.closest('[data-cod-node]') || (el.tagName === 'TR' && e.target.closest('button[data-cod-gopen]')))
                return;
            e.stopPropagation();
            const slot = el.dataset.codGopen;
            const [key, id] = slot.split('|');
            const opening = !state.repOpen.has(slot);
            whenLoaded(opening ? groupCardsOf(key, id) : null).then(() => fold(() => {
                if (opening)
                    state.repOpen.add(slot);
                else
                    state.repOpen.delete(slot);
            }));
        });
        $$('[data-cod-brpager]').forEach((pg) => bindListControls(pg, { onPage: (n) => { state.brPage = n; render(); scope.$('[data-cod-brtbl]')?.scrollIntoView({ block: 'nearest' }); }, onSize: setPageSize }));
        const subsHost = scope.$('[data-subs-host]');
        if (subsHost)
            connectRail(subsHost, state.subs, {
                id: 'subs', defs: subFields, groups: [[translate('pages.docEdit.institution'), 'name operator'], [translate('pages.ft.g.collect'), 'status end docs']],
                load: async (key) => kidsOf(state.subs.key).filter(k => matchesFields(subFields, withoutField(state.subs.fields, key), k)),
                change: fields => { state.subs.fields = fields; state.subs.page = 1; render(); }
            });
        $$('[data-cod-subs]').forEach((subsBox) => bindListControls(subsBox, { onPage: (pg) => { state.subs.page = pg; render(); }, onSize: setPageSize }));
        $$('[data-cod-list]').forEach((box) => {
            const l = lists[box.dataset.codList];
            if (!l)
                return;
            if (box.dataset.codList === 'late') {
                const change = fields => { l.fields = fields; l.page = 1; render(); };
                const clear = box.querySelector('[data-clear-late]');
                if (clear)
                    clear.onclick = () => change({});
                bindTableFilters(box, {
                    id: 'late', values: l.fields, change, defs: lateFields,
                    cols: Object.keys(lateFields).map(key => ({ key, label: box.querySelector(`[data-col="${key}"]`).textContent })),
                    load: (key, signal) => filterRows('/cod/report/items', and(l.base, fieldConditions(lateFields, withoutField(l.fields, key))), signal),
                });
            }
            bindListControls(box, {
                sort: l.sort,
                onSort: (sort) => { l.sort = sort; l.page = 1; render(); },
                onPage: (n) => { l.page = n; render(); },
                onSize: setPageSize,
            });
            if (l.cols)
                bindTableLayout(box.querySelector('[data-col-box]'), cardLayout(box.dataset.codList, l.cols), { onOrder: () => render() });
            box.querySelectorAll('tr[data-row]').forEach((tr) => {
                tr.onclick = (e) => { if (!e.target.closest('button, a, textarea, input'))
                    openNode(tr.dataset.row); };
                tr.onkeydown = (e) => { if (e.target === tr && e.key === 'Enter') {
                    e.preventDefault();
                    openNode(tr.dataset.row);
                } };
            });
        });
        const rc = scope.$('[data-cod-rconf]');
        if (rc)
            rc.onchange = () => { state.rep.conf = rc.checked; render(); };
        const imp = scope.$('[data-cod-import-file]');
        if (imp)
            imp.onchange = () => { if (imp.files.length) {
                state.imported = true;
                render();
            } };
        if (state.view === 'new' && state.form)
            bindForm();
        const tree = $('[data-tpane="cod"]');
        const main = $('.cod-main');
        if (tree && main && main.closest('.mshell')) {
            main.insertAdjacentHTML('afterbegin', `<button type="button" class="cod-phone-tree" data-cod-tree-open aria-haspopup="dialog">${esc(translate('mobile.ui.changeOrg'))}<span aria-hidden="true">›</span></button>`);
            if (!tree.querySelector('[data-cod-done]'))
                tree.insertAdjacentHTML('afterbegin', `<button type="button" class="cod-phone-done" data-cod-done>${esc(translate('pages.done'))}</button>`);
            $('[data-cod-tree-open]').onclick = () => {
                $('.cod-page').classList.add('cod-tree-open');
                treeLayer = openLayer({ root: () => scope.$('[data-tpane="cod"]'), kind: 'sheet', modal: true, history: true, close: closeTree, initial: $('[data-cod-done]') });
            };
            $('[data-cod-done]').onclick = closeTree;
        }
        const sections = $('[data-cod-sections]');
        if (sections)
            sections.onclick = async () => {
                const tabs = $$('[data-cod-tab]');
                const selected = await actionSheet({ title: translate('mobile.ui.sections'), actions: [...tabs].map(tab => ({
                        key: tab.dataset.codTab, label: tab.textContent.trim(), accent: tab.classList.contains('active'),
                    })) });
                if (selected && sections.isConnected)
                    [...tabs].find(b => b.dataset.codTab === selected)?.click();
            };
        $$('[data-cod-tab]').forEach((b) => b.onclick = () => { state.tab = b.dataset.codTab; go(`${COD_HREF}?node=${state.selected}&tab=${state.tab}`, { replace: true }); });
        $$('[data-dd-toggle]').forEach((b) => b.onclick = (ev) => {
            ev.stopPropagation();
            const dd = b.closest('.dd');
            const open = !dd.classList.contains('open');
            dd.classList.toggle('open', open);
            b.setAttribute('aria-expanded', String(open));
            if (open)
                document.addEventListener('click', () => { dd.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }, { once: true });
        });
        on('data-cod-edit', (e) => { if (!e.loading && e.card.key === state.selected)
            editNode(e); });
        on('data-cod-assign', (e) => { if (!e.loading && e.card.key === state.selected)
            assignNode(e); });
        on('data-cod-delete', (e) => { if (!e.loading && e.card.key === state.selected)
            deleteNode(e); });
        on('data-cod-add', (e, b) => addChild(e, b.dataset.codAdd));
        on('data-cod-oc', (e) => createOc(e));
        on('data-cod-goto-oc', (e, b) => gotoOc(ocList(e)[+b.dataset.codGotoOc || 0]));
        on('data-cod-all-oc', (e) => openAllOc(e.card));
        on('data-cod-finish', (e) => finish(e));
        on('data-cod-upload', () => { state.tab = 'docs'; go(`${COD_HREF}?node=${state.selected}&tab=docs`, { replace: true }); });
        on('data-cod-pick', (e) => pickFiles(e));
        $$('[data-cod-pick-type]').forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); pickFiles(current(), b.dataset.codPickType); });
        bindLifecycle(scope.root);
        on('data-cod-move', (e, b) => {
            const to = b.dataset.codMove;
            if (to === 'oc') {
                createOc(e);
                return;
            }
            write(e.card.key, (id) => apiPost(`/cod/nodes/${id}/status`, { status_id: statusOf(to).id }), 'Статус не изменён');
        });
        if (state.view === 'card' && state.tab === 'assets')
            $$('[data-cod-code]').forEach((b) => b.onclick = () => toggleCode(b.dataset.codCode));
        $$('[data-cod-qty]').forEach((inp) => {
            inp.onchange = () => withFocus(scope.root, () => setQty(inp));
            inp.onkeydown = (ev) => { if (ev.key === 'Enter') {
                ev.preventDefault();
                nextQty(inp);
            } };
        });
        on('data-cod-await-mark', (e) => awaitDialog(e));
        const problem = scope.$('[data-cod-problem]');
        const problemHint = problem && problem.closest('[data-sec]')?.querySelector(':scope > .card-head > .hint');
        if (problemHint)
            problem.oninput = () => { const text = firstWords(problem.value) || cs('problem.none'); problemHint.textContent = text; problemHint.title = text; };
        if (problem)
            problem.onchange = () => {
                const e = current();
                write(e.card.key, (id) => patchNode(e.card.key, id, { problem: problem.value.trim() }), 'Проблематика не сохранена');
            };
        $$('[data-cod-doc-move]').forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); moveDocDialog(current(), b.dataset.codDocMove); });
        $$('[data-cod-doc-del]').forEach((b) => b.onclick = (ev) => { ev.stopPropagation(); deleteDoc(current(), b.dataset.codDocDel); });
        const groups = $$('.cod-group[data-note-field^="type-"]');
        $$('.cod-doc-row[draggable]').forEach((r) => {
            r.ondragstart = (ev) => {
                ev.dataTransfer.setData('text/x-cod-doc', r.dataset.codViewDoc);
                ev.dataTransfer.effectAllowed = 'move';
                const d = docOf(current(), r.dataset.codViewDoc);
                groups.forEach((g) => {
                    const off = !!d && typeRefuses(g.dataset.noteField.slice(5), [{ name: d.fileName }]);
                    g.classList.toggle('cod-drop-off', off);
                    if (off)
                        g.title = translate('attach.pdfOnlyKindMove');
                });
            };
            r.ondragend = () => groups.forEach((g) => { g.classList.remove('cod-drop-off'); g.removeAttribute('title'); });
        });
        groups.forEach((g) => {
            const type = g.dataset.noteField.slice(5);
            g.ondragover = (ev) => {
                if (!ev.dataTransfer.types.includes('text/x-cod-doc'))
                    return;
                ev.preventDefault();
                if (g.classList.contains('cod-drop-off')) {
                    ev.dataTransfer.dropEffect = 'none';
                    return;
                }
                g.classList.add('cod-drop-on');
            };
            g.ondragleave = () => g.classList.remove('cod-drop-on');
            g.ondrop = (ev) => { const id = ev.dataTransfer.getData('text/x-cod-doc'); g.classList.remove('cod-drop-on'); if (id && !g.classList.contains('cod-drop-off')) {
                ev.preventDefault();
                ev.stopPropagation();
                moveDoc(current(), id, type);
            } };
        });
        $$('[data-cod-view-doc]').forEach((r) => r.onclick = () => {
            const e = current();
            const vd = viewerDocs(e).find((x) => x.id === r.dataset.codViewDoc);
            if (!vd)
                return;
            viewerUi.viewerClosed = false;
            loadDocFiles([vd]).then(() => { if (alive)
                openDocViewer(vctx, 'oc', vd.id); });
        });
        if (state.view === 'card' && state.tab === 'docs' && current()) {
            bindViewer(vctx);
            bindSplitPanes(vctx);
            viewerDelete();
        }
        if (state.view === 'card' && state.tab === 'history' && current())
            bindAudit(scope, render);
        on('data-cod-builder', () => openBuilder());
        if (state.view === 'card' && cardSecs[state.tab])
            cardSecs[state.tab].bind(scope.root);
        if (state.view === 'card' && current()?.card) {
            const ictx = invCtx(current());
            if (state.tab === 'inventory')
                bindInventory(scope.root, ictx);
            if (state.tab === 'assets')
                bindInventoryAssets(scope.root, ictx);
            if (state.tab === 'docs') {
                bindImport(scope.root, ictx);
                bindOwnerDocs(scope.root, { ...ictx, subs: nodeInvView(current()).subs });
            }
            if (state.tab === 'general')
                bindNodeSummary(scope.root, ictx);
        }
        if (state.view === 'report')
            repSec.bind(scope.root);
        if (state.view === 'higher')
            hiSec.bind(scope.root);
        if (state.view === 'builder' || state.view === 'myreports')
            bindBuilder(scope.root, builderCtx());
    }
    function builderCtx() {
        const r = state.rep;
        const conf = !!(r.conf && isAdmin());
        return {
            tabFilters: () => ({ ...(r.region ? { region_ids: [+r.region] } : {}), ...(r.operator ? { operator_ids: [+r.operator] } : {}), ...(r.level ? { kind: r.level } : {}), include_confidential: conf }),
            tabLabels: () => [
                r.region ? regionShort((nodes().find((n) => String(n.regionId) === String(r.region)) || {}).region || '') : '',
                r.operator ? (operatorUsers().find((u) => String(u.id) === String(r.operator)) || {}).name || '' : '',
                r.level ? rp(`level.${r.level}`) : '',
                conf ? translate('pages.cod.bld.filter.conf') : '',
            ].filter(Boolean),
            statuses: STATUSES, repRow, statusChip, stackHTML, legendHTML, bindTip,
            statusExtras: (i) => `${awaitingHTML({ awaiting: !!i.awaiting_reply, awaitingSince: i.awaiting_since })}${ocLinkHTML({ status: statusById(i.status_id).code, ocCards: i.oc_cards || [] })}`,
            toast: host.toast, openNode, back: () => goTo('report'), repaint: () => render(),
        };
    }
    function nodeFields(c) {
        return {
            ...(c.kind === 'obj' ? { object_name: c.name } : {}),
            confidential: c.confidential, inactive: c.inactive, property_id: c.propertyId,
            allowed_user_ids: c.allowed.map((u) => u.id), problem: c.problem || null, awaiting_reply: !!c.awaiting,
        };
    }
    const NODE_PATHS = Object.fromEntries(['object_name', 'confidential', 'inactive', 'property_id', 'allowed_user_ids', 'problem', 'awaiting_reply'].map((k) => [k, k]));
    function patchNode(key, id, next) {
        const c = entryOf(key).card;
        const patch = withVersion(c.version, diffOps(nodeFields(c), next, NODE_PATHS));
        return patch ? apiPatch(`/cod/nodes/${id}`, patch) : null;
    }
    const assetBody = (a) => {
        const int = (v) => (v == null ? null : Math.round(v));
        return {
            code_id: +a.code, tz: a.tz ?? null, declared: a.declared ?? null, inventory: a.inventory ?? null, docs: a.docs ?? null,
            units_declared: int(a.units && a.units.declared), units_inventory: int(a.units && a.units.inventory), units_docs: int(a.units && a.units.docs),
        };
    };
    function setQty(inp) {
        const [code, key] = inp.dataset.codQty.split('|');
        const form = state.view === 'new';
        const subBox = form ? inp.closest('[data-cf-sub-box]') : null;
        const list = subBox ? state.form.subs[+subBox.dataset.cfSubBox].assets : form ? state.form.assets : structuredClone(current().card.assets);
        const a = list.find((x) => x.code === code);
        const v = inp.value.trim().replace(',', '.');
        if (v !== '' && !(+v >= 0)) {
            host.toast('Количество — число не меньше нуля', 'warn');
            render();
            return;
        }
        if (key.startsWith('u.')) {
            a.units = a.units || {};
            a.units[key.slice(2)] = v === '' ? null : +v;
        }
        else
            a[key] = v === '' ? null : +v;
        if (form) {
            render();
            return;
        }
        const e = current();
        return write(e.card.key, (id) => apiPut(`/cod/nodes/${id}/assets`, list.map(assetBody)), 'Активы не сохранены');
    }
    async function toggleCode(codeId) {
        const e = current();
        const c = data.codes.find((x) => x.id === codeId);
        if (!e || !c)
            return;
        const list = structuredClone(e.card.assets);
        const row = list.find((a) => a.code === codeId);
        let next;
        if (row) {
            const filled = ['tz', 'declared', 'inventory', 'docs'].some((k) => row[k] != null) || (row.units && Object.values(row.units).some((v) => v != null));
            if (filled && !await confirmDialog({ title: 'Убрать код учёта?', text: `«${c.name}» уйдёт из активов вместе с введёнными количествами.`, okLabel: 'Убрать', danger: true }))
                return;
            next = list.filter((a) => a.code !== codeId);
        }
        else {
            next = [...list, { code: c.id, name: c.name, unit: c.unit, land: c.land, tz: null, declared: null, inventory: null, docs: null, ...(c.land ? { units: {} } : {}) }].sort((x, y) => x.name.localeCompare(y.name));
        }
        return write(e.card.key, (id) => apiPut(`/cod/nodes/${id}/assets`, next.map(assetBody)), 'Активы не сохранены');
    }
    function nextQty(inp) {
        const col = inp.dataset.codQty.split('|')[1].replace('u.', '');
        const list = Array.from(scope.$$('[data-cod-qty]')).filter((x) => x.dataset.codQty.split('|')[1].replace('u.', '') === col);
        const next = list[list.indexOf(inp) + 1];
        if (next) {
            next.focus({ preventScroll: true });
            next.select();
            return;
        }
        withFocus(scope.root, () => setQty(inp));
    }
    function finish(e) {
        write(e.card.key, (id) => apiPost(`/cod/nodes/${id}/finish`, {}), 'Сбор не завершён');
    }
    function openAllOc(node) {
        if (!node.id)
            return;
        const st = { page: 1, size: loadPageSize(OC_PAGE_KEY), total: node.cardsTotal, rows: [], error: '', seq: 0 };
        const tx = (k, p) => esc(cs(`ocList.${k}`, p));
        let box = null;
        const paint = () => {
            if (!box)
                return;
            const body = st.error ? `<div class="inotice">${esc(st.error)}</div>`
                : `<table class="itbl dtbl-grid cod-oc-list"><thead><tr><th>${tx('number')}</th><th>${tx('section')}</th><th>${tx('kind')}</th><th>${tx('status')}</th><th class="num">${tx('created')}</th></tr></thead>
          <tbody>${st.rows.map((x, i) => `<tr data-cod-oc-row="${i}" tabindex="0"><td class="mono">${esc(x.id)}</td><td>${esc(MOVABLE_TYPES.has(x.typeId) ? tx('movable') : tx('estate'))}</td><td class="ell">${esc(x.kind)}</td><td class="ell">${esc(x.status)}</td><td class="num">${esc(x.at)}</td></tr>`).join('')}</tbody></table>`;
            box.innerHTML = `${body}${pagerHTML({ page: st.page, pageSize: st.size, total: st.total, sizes: PAGE_SIZES })}`;
            box.querySelectorAll('[data-cod-oc-row]').forEach((r) => {
                const go = () => { box.closest('.modal-back')?.querySelector('[data-modal-cancel]')?.click(); gotoOc(st.rows[+r.dataset.codOcRow]); };
                r.onclick = go;
                r.onkeydown = (ev) => { if (ev.key === 'Enter')
                    go(); };
            });
            bindListControls(box, {
                onPage: (p) => { st.page = p; load(); },
                onSize: (n) => { st.size = n; st.page = 1; savePageSize(OC_PAGE_KEY, n); load(); },
            });
        };
        const load = async () => {
            const ask = ++st.seq;
            const query = listQuery({ orderBy: 'created asc', top: st.size, skip: (st.page - 1) * st.size });
            try {
                const res = await apiGet(`/cod/nodes/${node.id}/cards?${query}`);
                if (ask !== st.seq)
                    return;
                st.rows = ocList({ card: { cards: res.items || [] } });
                st.total = res.metadata?.pagination?.total_count ?? st.rows.length;
                st.error = '';
            }
            catch {
                if (ask !== st.seq)
                    return;
                st.error = cs('ocList.failed');
            }
            paint();
        };
        modal(cs('ocList.title', { name: node.name }), '<div data-cod-oc-all></div>', null, null, {
            wide: true,
            onMount: (back) => { box = back.querySelector('[data-cod-oc-all]'); paint(); load(); },
        });
    }
    async function gotoOc(x) {
        if (!x)
            return;
        try {
            const card = await apiGet(`/cards/${x.cardId}`);
            const kind = kindByCode(card.type && card.type.code);
            if (!kind) {
                host.toast(`Вид карточки ${x.id} не поддерживается`, 'warn');
                return;
            }
            go(build({ typeId: kind.id, ocId: x.cardId }));
        }
        catch (err) {
            fail('Карточка ОЦ не открылась')(err);
        }
    }
    function bindForm() {
        const e = state.form;
        const $ = (q) => scope.$(q);
        const keep = () => {
            const name = $('[data-cf="name"]');
            if (name)
                e.name = name.value;
            scope.$$('[data-cc]').forEach((i) => { e.contact[i.dataset.cc] = i.value; });
            scope.$$('[data-cs-name]').forEach((i) => { e.subs[+i.dataset.csName].name = i.value; });
            scope.$$('[data-cs-c]').forEach((i) => { const [k, f] = i.dataset.csC.split('|'); e.subs[+k].contact[f] = i.value; });
            const pl = readPlace();
            if (pl)
                e.place = pl;
        };
        readPlace = bindPlace(scope.$('[data-cod-place]'), (sup) => { e.sup = sup; }, e.place);
        markInvalid();
        bindPhone(scope.$('[data-cc="phone"]'));
        scope.$$('[data-cs-c$="|phone"]').forEach(bindPhone);
        scope.$$('[data-cs-prop]').forEach((r) => r.onchange = () => { keep(); e.subs[+r.dataset.csProp].property = r.value; });
        scope.$$('[data-cs-flag]').forEach((c) => c.onchange = () => { keep(); const [k, f] = c.dataset.csFlag.split('|'); e.subs[+k][f] = c.checked; render(); });
        scope.$$('[data-cs-allow]').forEach((b) => b.onclick = () => { keep(); const x = e.subs[+b.dataset.csAllow]; const u = b.dataset.user; x.allowed = x.allowed.includes(u) ? x.allowed.filter((y) => y !== u) : [...x.allowed, u]; render(); });
        scope.$$('[data-cs-code]').forEach((b) => b.onclick = () => {
            keep();
            const x = e.subs[+b.dataset.csCode];
            const c = data.codes.find((y) => y.id === b.dataset.code);
            x.assets = x.assets.some((a) => a.code === c.id) ? x.assets.filter((a) => a.code !== c.id)
                : [...x.assets, { code: c.id, name: c.name, unit: c.unit, land: c.land, tz: null, declared: null, inventory: null, docs: null, ...(c.land ? { units: {} } : {}) }].sort((y, z) => y.name.localeCompare(z.name));
            render();
        });
        scope.$$('[data-cf-prop]').forEach((r) => r.onchange = () => { keep(); e.property = r.value; });
        scope.$$('[data-cf-flag]').forEach((c) => c.onchange = () => { keep(); e[c.dataset.cfFlag] = c.checked; render(); });
        scope.$$('[data-cf-allow]').forEach((b) => b.onclick = () => { keep(); const u = b.dataset.cfAllow; e.allowed = e.allowed.includes(u) ? e.allowed.filter((x) => x !== u) : [...e.allowed, u]; render(); });
        scope.$$('[data-cod-code]').forEach((b) => b.onclick = () => {
            keep();
            const c = data.codes.find((x) => x.id === b.dataset.codCode);
            e.assets = e.assets.some((a) => a.code === c.id) ? e.assets.filter((a) => a.code !== c.id)
                : [...e.assets, { code: c.id, name: c.name, unit: c.unit, land: c.land, tz: null, declared: null, inventory: null, docs: null, ...(c.land ? { units: {} } : {}) }].sort((x, y) => x.name.localeCompare(y.name));
            render();
        });
        const addSub = $('[data-cf-sub-add]');
        if (addSub)
            addSub.onclick = () => { keep(); e.subs.push(blankSub()); render(); };
        scope.$$('[data-cf-sub-del]').forEach((b) => b.onclick = () => { keep(); e.subs.splice(+b.dataset.cfSubDel, 1); render(); });
        $('[data-cod-form-cancel]').onclick = () => { const back = e.fromCard; state.form = null; if (back)
            goTo('card', back);
        else
            goTo('list'); };
        $('[data-cod-form-save]').onclick = () => { keep(); saveForm(); };
    }
    function markInvalid() {
        const e = state.form;
        skinSelects(scope.root);
        const fields = (e.invalid || []).map((q) => scope.$(q)).filter(Boolean);
        fields.forEach((el) => {
            const box = el.closest('.ifield') || el;
            box.classList.add('is-invalid');
            el.setAttribute('aria-invalid', 'true');
            const clear = () => { box.classList.remove('is-invalid'); el.removeAttribute('aria-invalid'); };
            el.addEventListener('input', clear, { once: true });
            el.addEventListener('change', clear, { once: true });
        });
        if (!e.reveal || !fields.length)
            return;
        e.reveal = false;
        const first = fields[0];
        first.scrollIntoView({ block: 'center', behavior: 'smooth' });
        const target = first.tagName === 'SELECT' ? first.closest('.psel')?.querySelector('.psel-value') || first : first;
        target.focus({ preventScroll: true });
    }
    async function saveForm() {
        const e = state.form;
        const place = readPlace() || e.place || null;
        const stop = (text, fields = []) => { host.toast(text, 'warn'); e.error = ''; e.invalid = fields; e.reveal = true; render(); };
        if (!e.name.trim())
            return stop('Укажите наименование.', ['[data-cf="name"]']);
        if (!place)
            return stop('Укажите область.', ['[data-ni-loc="region"]']);
        if (!e.contact.name.trim() || !e.contact.phone.trim()) {
            return stop('Укажите ФИО и телефон исполнителя от учреждения.', [!e.contact.name.trim() && '[data-cc="name"]', !e.contact.phone.trim() && '[data-cc="phone"]'].filter(Boolean));
        }
        if (!phoneValid(e.contact.phone))
            return stop('Телефон неполный: нужен номер вида +996 555 123 456.', ['[data-cc="phone"]']);
        if (!emailValid(e.contact.email))
            return stop('Email выглядит неверно: нужен адрес вида name@mail.kg.', ['[data-cc="email"]']);
        if (e.confidential && !e.allowed.length)
            return stop('Для конфиденциального учреждения выберите допущенных пользователей.', ['[data-cf-allow]']);
        if (!e.assets.some((a) => a.tz > 0))
            return stop('Выберите хотя бы один код учёта и укажите количество «В ТЗ».', ['[data-cod-code]']);
        for (const [i, x] of e.subs.entries()) {
            const at = (f) => `[data-cs-c="${i}|${f}"]`;
            const no = translate('pages.cod.card.sub.title', { n: i + 1 });
            if (!x.name.trim())
                return stop(`${no}: укажите наименование.`, [`[data-cs-name="${i}"]`]);
            if (!x.contact.name.trim() || !x.contact.phone.trim())
                return stop(`${no}: укажите ФИО и телефон исполнителя.`, [!x.contact.name.trim() && at('name'), !x.contact.phone.trim() && at('phone')].filter(Boolean));
            if (!phoneValid(x.contact.phone))
                return stop(`${no}: телефон неполный — нужен номер вида +996 555 123 456.`, [at('phone')]);
            if (!emailValid(x.contact.email))
                return stop(`${no}: email выглядит неверно — нужен адрес вида name@mail.kg.`, [at('email')]);
            if (x.confidential && !x.allowed.length)
                return stop(`${no}: выберите допущенных пользователей.`, [`[data-cs-allow="${i}"]`]);
            if (!x.inactive && !x.assets.some((a) => a.tz > 0))
                return stop(`${no}: выберите код учёта и укажите количество «В ТЗ».`, [`[data-cs-code="${i}"]`]);
        }
        e.invalid = [];
        const parentKey = e.sup ? `i${e.sup.id}` : null;
        const name = e.name.trim();
        const dup = nodes().find((x) => x.kind !== 'obj' && x.name.trim().toLowerCase() === name.toLowerCase() && (x.parentKey || null) === parentKey);
        if (dup)
            return stop(`Дубль: такое учреждение с тем же вышестоящим уже заведено — ${dup.name}.`);
        e.error = '';
        e.busy = true;
        render();
        const placeIds = { regionId: place.regionId, districtId: place.districtId, cityId: place.cityId };
        const createFull = async (f, superiorId) => {
            const inst = await createInstitution({ name: f.name.trim(), superiorId, ...placeIds });
            const key = `i${inst.id}`;
            await apiPost(`/institutions/${inst.id}/contacts`, { name: f.contact.name.trim(), position: f.contact.position.trim(), phone: f.contact.phone.trim(), email: f.contact.email.trim(), note: '' });
            const node = await apiPost(`/cod/institutions/${inst.id}/node`, {});
            applyView(key, node);
            const saved = await patchNode(key, node.id, {
                confidential: f.confidential, inactive: f.inactive, property_id: propId(f.property),
                allowed_user_ids: f.allowed.map(userIdByName).filter(Boolean),
            });
            if (saved)
                applyView(key, saved);
            applyView(key, await apiPut(`/cod/nodes/${node.id}/assets`, f.assets.filter((a) => a.tz > 0 || a.declared != null).map(assetBody)));
            return inst;
        };
        try {
            const inst = await createFull({ ...e, name }, e.sup ? e.sup.id : null);
            const key = `i${inst.id}`;
            for (const x of e.subs)
                await createFull(x, inst.id);
            host.toast('Учреждение создано', 'ok');
            state.form = null;
            state.tab = 'general';
            loadTree();
            goTo('card', key);
        }
        catch (err) {
            e.busy = false;
            fail('Учреждение не создано')(err);
            if (alive)
                render();
        }
        return null;
    }
    function editNode(entry) {
        const n = entry.card;
        const users = allowUsers().map((u) => u.name);
        let allowed = n.allowed.map((u) => u.name);
        let sup;
        let readLoc = () => null;
        const c = entry.contact || {};
        const msSummary = () => (allowed.length
            ? `<span class="ms-summary" title="${esc(allowed.join(', '))}">${esc(allowed[0])}</span>${allowed.length > 1 ? `<span class="ms-count">+${allowed.length - 1}</span>` : ''}`
            : '<span class="muted">Не выбраны</span>');
        const tabs = [['inst', n.kind === 'obj' ? 'Объект' : 'Учреждение'], ...(n.kind === 'obj' ? [] : [['assets', 'Активы'], ['contact', 'Контакт исполнителя']])];
        let assets = structuredClone(n.assets);
        const assetsEdit = canEditAssets();
        const assetsPaneHTML = () => (assetsEdit ? codeChipsHTML(assets) : '')
            + (assets.length ? assetsTableHTML(assets, { edit: assetsEdit, editTz: assetsEdit && isAdmin() }) : `<div class="ihint">${esc(cs('assets.none'))}</div>`);
        const props = propNames();
        const instPane = `<div class="iform-grid cod-modal" data-cod-place>
      <label class="ifield wide"><span>Наименование *</span><input class="input" data-e="name" value="${esc(n.kind === 'obj' ? n.name : ((dictNode(n.instId) || {}).originalName || n.name))}"></label>
      ${n.kind === 'obj' ? field('Подведомственное', n.institution.name, true) : `<label class="ifield wide"><span>Вышестоящее учреждение</span><div data-ni-sup>${institutionFieldHTML('codSuperior', null, { placeholder: ref(n.superior) || 'Нет — верхний уровень', clearLabel: 'Нет — верхний уровень' })}</div></label>`}
      ${n.kind === 'obj' ? '' : `<label class="ifield"><span>Область *</span><select class="select" data-ni-loc="region"></select></label>
      <label class="ifield"><span>Район</span><select class="select" data-ni-loc="district"></select></label>
      <label class="ifield"><span>Город или село</span><select class="select" data-ni-loc="city"></select></label>
      <div class="ifield"><span>Сейчас</span><div class="ihint">${esc(placeOf(n))}</div></div>`}
      <div class="ifield"><span>Имущество *</span><div class="cod-radios">${props.map((p) => `<label class="cod-chk"><input type="radio" name="codPropE" data-e-prop value="${esc(p)}" ${n.property === p ? 'checked' : ''}><span>${esc(p)}</span></label>`).join('')}</div></div>
      ${n.kind === 'obj' ? '' : `<div class="ifield"><span>Признаки</span><div class="cod-radios"><label class="cod-chk"><input type="checkbox" data-e-flag="confidential" ${n.confidential ? 'checked' : ''}><span>Конфиденциальное</span></label><label class="cod-chk"><input type="checkbox" data-e-flag="inactive" ${n.inactive ? 'checked' : ''}><span>Не активное</span></label></div></div>
      <div class="ifield wide" data-e-allowed ${n.confidential ? '' : 'hidden'}><span>Допущенные пользователи *</span>
        <div class="ms cod-ms"><button type="button" class="ms-control" data-e-ms aria-expanded="false">${msSummary()}<span class="chev">▾</span></button>
          <div class="ms-drop" hidden>${msDropBodyHTML({ options: users, selected: allowed, optAttr: 'e-allow', search: false })}</div></div></div>`}
    </div>`;
        const contactPane = n.kind === 'obj' ? '' : `<div class="iform-grid cod-modal">
      <label class="ifield"><span>ФИО *</span><input class="input" data-ec="name" value="${esc(c.name || '')}"></label>
      <label class="ifield"><span>Должность</span><input class="input" data-ec="position" value="${esc(c.position || '')}"></label>
      <label class="ifield"><span>Телефон *</span><input class="input" type="tel" inputmode="tel" data-ec="phone" value="${esc(formatPhone(c.phone) || c.phone || '')}" placeholder="+996 555 123 456" maxlength="50"></label>
      <label class="ifield"><span>Email</span><input class="input" type="email" data-ec="email" value="${esc(c.email || '')}" placeholder="name@mail.kg"></label>
    </div>`;
        openModal(`<div class="modal-head">Редактировать: ${esc(n.name)}</div>
      <div class="modal-body cod-edit-body">
        ${tabs.length > 1 ? `<div class="tabs cod-edit-tabs" role="tablist">${tabs.map(([k, l], i) => `<button type="button" class="tab ${i ? '' : 'active'}" role="tab" aria-selected="${!i}" data-et="${k}"><span class="cod-step">${i + 1}</span>${l}</button>`).join('')}</div>` : ''}
        <div data-ep="inst">${instPane}</div><div data-ep="assets" hidden><div class="cod-edit-assets" data-e-assets>${n.kind === 'obj' ? '' : assetsPaneHTML()}</div></div><div data-ep="contact" hidden>${contactPane}</div>
        <div class="modal-err" data-modal-err hidden></div></div>
      <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>Отмена</button><button class="btn btn-ok" data-modal-ok>Сохранить</button></div>`, {
            dismiss: (close) => close(),
            onMount(back, close) {
                back.querySelector('.modal').classList.add('cod-modal-wide', 'cod-edit-sheet');
                const q = (s) => back.querySelector(s);
                const show = (key) => {
                    back.querySelectorAll('[data-et]').forEach((t) => {
                        const active = t.dataset.et === key;
                        t.classList.toggle('active', active);
                        t.setAttribute('aria-selected', String(active));
                    });
                    if (document.querySelector('.mshell'))
                        q('.cod-edit-body').scrollTop = 0;
                    back.querySelectorAll('[data-ep]').forEach((p) => { p.hidden = p.dataset.ep !== key; });
                };
                back.querySelectorAll('[data-et]').forEach((t) => t.onclick = () => show(t.dataset.et));
                if (n.kind !== 'obj') {
                    const inst = dictNode(n.instId);
                    readLoc = bindPlace(q('[data-cod-place]'), (x) => { sup = x; }, inst ? {
                        regionId: inst.region ? inst.region.id : null,
                        districtId: inst.district ? inst.district.id : null,
                        cityId: inst.city ? inst.city.id : null,
                    } : null);
                }
                bindPhone(q('[data-ec="phone"]'));
                const ms = q('[data-e-ms]');
                const assetsBox = q('[data-e-assets]');
                const bindAssets = () => {
                    if (!assetsBox)
                        return;
                    const table = assetsBox.querySelector('.cod-assets');
                    if (table && document.querySelector('.mshell')) {
                        const headings = Array.from(table.tHead.rows[0].cells, (cell) => cell.textContent);
                        for (const row of table.tBodies[0].rows) {
                            for (const cell of Array.from(row.cells).slice(2)) {
                                cell.dataset.label = headings[cell.cellIndex];
                                cell.querySelector('input')?.setAttribute('aria-label', `${row.cells[0].textContent}, ${cell.dataset.label}, ${row.cells[1].textContent}`);
                            }
                        }
                    }
                    assetsBox.querySelectorAll('[data-cod-code]').forEach((b) => b.onclick = () => {
                        const c = data.codes.find((x) => x.id === b.dataset.codCode);
                        assets = assets.some((a) => a.code === c.id) ? assets.filter((a) => a.code !== c.id)
                            : [...assets, { code: c.id, name: c.name, unit: c.unit, land: c.land, tz: null, declared: null, inventory: null, docs: null, ...(c.land ? { units: {} } : {}) }].sort((x, y) => x.name.localeCompare(y.name));
                        assetsBox.innerHTML = assetsPaneHTML();
                        bindAssets();
                    });
                    assetsBox.querySelectorAll('[data-cod-qty]').forEach((inp) => inp.onchange = () => {
                        const [code, k] = inp.dataset.codQty.split('|');
                        const a = assets.find((x) => x.code === code);
                        const val = inp.value.trim().replace(',', '.');
                        if (val !== '' && !(+val >= 0)) {
                            inp.value = '';
                            return;
                        }
                        const num = val === '' ? null : +val;
                        if (k.startsWith('u.')) {
                            a.units = a.units || {};
                            a.units[k.slice(2)] = num;
                        }
                        else
                            a[k] = num;
                        assetsBox.innerHTML = assetsPaneHTML();
                        bindAssets();
                    });
                };
                bindAssets();
                if (ms) {
                    const drop = ms.nextElementSibling;
                    ms.onclick = () => { drop.hidden = !drop.hidden; ms.setAttribute('aria-expanded', String(!drop.hidden)); };
                    drop.onchange = (ev) => {
                        const box = ev.target.closest('[data-e-allow]');
                        if (!box)
                            return;
                        const u = box.dataset.eAllow;
                        allowed = box.checked ? [...new Set([...allowed, u])] : allowed.filter((x) => x !== u);
                        ms.innerHTML = `${msSummary()}<span class="chev">▾</span>`;
                    };
                    back.addEventListener('mousedown', (ev) => { if (!drop.hidden && !ev.target.closest('.cod-ms')) {
                        drop.hidden = true;
                        ms.setAttribute('aria-expanded', 'false');
                    } });
                }
                const conf = q('[data-e-flag="confidential"]');
                if (conf)
                    conf.onchange = () => { q('[data-e-allowed]').hidden = !conf.checked; };
                q('[data-modal-cancel]').onclick = close;
                const okBtn = q('[data-modal-ok]');
                okBtn.onclick = async () => {
                    const err = q('[data-modal-err]');
                    const v = (s) => (q(s) ? q(s).value.trim() : '');
                    const flag = (k) => !!(q(`[data-e-flag="${k}"]`) && q(`[data-e-flag="${k}"]`).checked);
                    const say = (tab, t) => { show(tab); err.textContent = t; err.hidden = false; return null; };
                    const name = v('[data-e="name"]');
                    if (!name)
                        return say('inst', 'Укажите наименование');
                    if (flag('confidential') && !allowed.length)
                        return say('inst', 'Выберите допущенных пользователей');
                    if (n.kind !== 'obj' && (!v('[data-ec="name"]') || !v('[data-ec="phone"]')))
                        return say('contact', 'Укажите ФИО и телефон исполнителя');
                    if (n.kind !== 'obj' && !phoneValid(v('[data-ec="phone"]')))
                        return say('contact', 'Телефон неполный: нужен номер вида +996 555 123 456');
                    if (n.kind !== 'obj' && !emailValid(v('[data-ec="email"]')))
                        return say('contact', 'Email выглядит неверно: нужен адрес вида name@mail.kg');
                    err.hidden = true;
                    const key = n.key;
                    const propName = (q('[data-e-prop]:checked') || {}).value || n.property;
                    const nodePatch = {
                        ...(n.kind === 'obj' ? { object_name: name } : {}),
                        property_id: propId(propName) ?? n.propertyId,
                        ...(n.kind === 'obj' ? {} : { confidential: flag('confidential'), inactive: flag('inactive'), allowed_user_ids: allowed.map(userIdByName).filter(Boolean) }),
                    };
                    const nodeChanged = diffOps(nodeFields(n), nodePatch, NODE_PATHS).length > 0;
                    const assetsChanged = n.kind !== 'obj' && JSON.stringify(assets.map(assetBody)) !== JSON.stringify(n.assets.map(assetBody));
                    okBtn.disabled = true;
                    staleHit = false;
                    let ok = true;
                    try {
                        if (n.kind !== 'obj') {
                            const inst = dictNode(n.instId);
                            const place = readLoc();
                            const supId = sup === undefined ? (inst ? inst.superiorId : (n.superior ? n.superior.id : null)) : (sup ? sup.id : null);
                            if (name !== ((inst || {}).originalName || n.name) || sup !== undefined || place) {
                                await updateInstitution(n.instId, {
                                    name, superiorId: supId,
                                    regionId: place ? place.regionId : (inst && inst.region ? inst.region.id : null),
                                    districtId: place ? place.districtId : (inst && inst.district ? inst.district.id : null),
                                    cityId: place ? place.cityId : (inst && inst.city ? inst.city.id : null),
                                });
                            }
                            const contact = { name: v('[data-ec="name"]'), position: v('[data-ec="position"]'), phone: v('[data-ec="phone"]'), email: v('[data-ec="email"]') };
                            const was = entry.contact || {};
                            if (['name', 'position', 'phone', 'email'].some((k) => contact[k] !== (was[k] || ''))) {
                                const row = was.id
                                    ? await apiPatch(`/contacts/${was.id}`, withVersion(was.version, diffOps(was, contact, { name: 'name', position: 'position', phone: 'phone', email: 'email' })))
                                    : await apiPost(`/institutions/${n.instId}/contacts`, { ...contact, note: '' });
                                entry.contact = { id: row.id, version: row.version || null, ...contact };
                            }
                        }
                    }
                    catch (e) {
                        if (isStaleRecord(e)) {
                            staleHit = true;
                            staleNotice();
                            entry.contact = undefined;
                            loadTree();
                            loadView(key, true);
                            ok = false;
                        }
                        else
                            ok = fail('Изменения не сохранены')(e);
                    }
                    if (ok && nodeChanged)
                        ok = await write(key, (id) => patchNode(key, id, nodePatch), 'Изменения не сохранены');
                    if (ok && assetsChanged)
                        ok = await write(key, (id) => apiPut(`/cod/nodes/${id}/assets`, assets.map(assetBody)), 'Активы не сохранены');
                    okBtn.disabled = false;
                    if (!ok) {
                        if (staleHit)
                            close();
                        return null;
                    }
                    close();
                    if (n.kind !== 'obj' && (name !== n.name || sup !== undefined))
                        loadTree();
                    loadView(key, true);
                    render();
                    return null;
                };
            },
        });
    }
    async function awaitDialog(entry) {
        const n = entry.card;
        if (n.awaiting) {
            if (!await confirmDialog({ title: cs('awaiting.removeTitle'), text: cs('awaiting.removeText'), okLabel: cs('awaiting.remove') }))
                return;
            if (await write(n.key, (id) => patchNode(n.key, id, { awaiting_reply: false }), cs('awaiting.failed')))
                render();
            return;
        }
        if (!awaitAllowed(n))
            return;
        modal(cs('awaiting.mark'), `<label class="ifield wide"><span>${esc(cs('problem.label'))} *</span>
      <textarea class="input cod-problem" data-await-problem rows="4">${esc(n.problem)}</textarea>
      <span class="ihint">${esc(cs('awaiting.hint'))}</span></label>`, cs('awaiting.set'), (back) => {
            const text = back.querySelector('[data-await-problem]').value.trim();
            if (!text)
                return cs('awaiting.hint');
            return write(n.key, (id) => patchNode(n.key, id, { problem: text, awaiting_reply: true }), cs('awaiting.failed'))
                .then((ok) => { if (ok)
                render(); return ok ? null : cs('awaiting.failed'); });
        }, {
            onMount: (back) => {
                const area = back.querySelector('[data-await-problem]');
                const ok = back.querySelector('[data-modal-ok]');
                const sync = () => { ok.disabled = !area.value.trim(); };
                area.addEventListener('input', sync);
                sync();
            },
        });
    }
    function assignNode(entry) {
        const n = entry.card;
        const ops = (n.confidential ? operatorUsers().filter((u) => n.allowed.some((a) => a.id === u.id)) : operatorUsers());
        const body = n.inactive ? `<div class="ihint">${esc(cs('assign.inactive'))}</div>` : `<div class="iform-grid cod-modal">
      <div class="ihint wide">${esc(n.confidential ? cs('assign.whoConf') : cs('assign.who'))}</div>
      <label class="ifield wide"><span>${esc(cs('assign.operator'))}</span><select class="select" data-ea="op"><option value="">${esc(cs('assign.noOperator'))}</option>${ops.map((u) => `<option value="${u.id}" ${String(u.id) === String(n.operatorId) ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>
      <label class="ifield"><span>${esc(cs('assign.start'))}</span>${dateFieldHTML({ value: ruToIso(n.start || today()) || '', attrs: 'data-ea="start"', label: cs('assign.start') })}</label>
      <label class="ifield"><span>${esc(cs('assign.end'))}</span>${dateFieldHTML({ value: ruToIso(n.end || '') || '', attrs: 'data-ea="end"', label: cs('assign.end') })}</label>
      <div class="ihint wide">${esc(cs('assign.after'))}</div></div>`;
        modal(`${cs('assign.title')}: ${n.name}`, body, n.inactive ? '' : cs('assign.save'), (back) => {
            const v = (q) => back.querySelector(q).value.trim();
            const op = v('[data-ea="op"]');
            const start = v('[data-ea="start"]');
            const end = v('[data-ea="end"]');
            if (op && !end)
                return cs('assign.endRequired');
            if (op && start && end < start)
                return cs('assign.endBeforeStart');
            if (String(op) === String(n.operatorId || '') && (!op || (start === (ruToIso(n.start) || '') && end === (ruToIso(n.end) || ''))))
                return null;
            return write(n.key, (id) => apiPut(`/cod/nodes/${id}/assignment`, {
                operator_id: op ? +op : null, work_start: op ? start || null : null, work_end: op ? end : null,
            }), cs('assign.failed')).then((ok) => { if (ok)
                render(); return ok ? null : cs('assign.failed'); });
        }, { onMount: (back) => skinSelects(back) });
    }
    function addChild(entry, kind) {
        const parent = entry.card;
        if (kind === 'sub') {
            const inst = dictNode(parent.instId);
            state.form = {
                ...blankForm(), fromCard: parent.key, sup: inst || { id: parent.instId, name: parent.name },
                place: inst ? { regionId: inst.region ? inst.region.id : null, districtId: inst.district ? inst.district.id : null, cityId: inst.city ? inst.city.id : null } : null,
            };
            goTo('new');
            return;
        }
        modal(kind === 'obj' ? 'Новый объект подведомственного' : 'Новое подведомственное', `<div class="iform-grid cod-modal">
      <label class="ifield wide"><span>Наименование *</span><input class="input" data-add-name placeholder="${kind === 'obj' ? 'Нежилое здание, земельный участок, транспортное средство' : 'Наименование подведомственного'}"></label>
      ${field(kind === 'obj' ? 'Подведомственное' : 'Вышестоящее учреждение', parent.name, true)}
      ${kind === 'obj' ? field('Оператор ЦОД и даты работ', parent.operator ? `${parent.operator}, ${parent.start} – ${parent.end}` : '—', true) : ''}
    </div>`, 'Создать', async (back) => {
            const name = back.querySelector('[data-add-name]').value.trim();
            if (!name)
                return 'Укажите наименование';
            if (kidsOf(parent.key).some((x) => x.name.toLowerCase() === name.toLowerCase()))
                return 'Такое уже есть у этого учреждения';
            try {
                let key;
                if (kind === 'obj') {
                    const id = await ensureNodeId(parent.key);
                    const v = await apiPost(`/cod/nodes/${id}/objects`, { name });
                    key = v.key;
                    applyView(key, v);
                }
                else {
                    const inst = dictNode(parent.instId);
                    const row = await createInstitution({
                        name, superiorId: parent.instId,
                        regionId: inst && inst.region ? inst.region.id : null, districtId: inst && inst.district ? inst.district.id : null, cityId: inst && inst.city ? inst.city.id : null,
                    });
                    key = `i${row.id}`;
                }
                host.toast(kind === 'obj' ? 'Объект заведён' : 'Подведомственное создано', 'ok');
                loadTree();
                goTo('card', key, kind === 'obj' ? 'docs' : 'general');
                return null;
            }
            catch (err) {
                fail(kind === 'obj' ? 'Объект не заведён' : 'Подведомственное не создано')(err);
                return err.message || 'Не удалось сохранить';
            }
        });
    }
    function createOc(entry) {
        const n = entry.card;
        const set = n.requiredSet;
        const kind = set === 'vehicle' ? 'movable' : 'estate';
        const pick = (code, label, attr) => { const list = freeDocs(n, code); return list.length ? `<label class="ifield wide"><span>${label} *</span><select class="select" data-oc-doc="${attr}">${list.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label>` : ''; };
        const docsHTML = set === 'vehicle' ? pick('tpVehicle', 'Техпаспорт (ТС)', 'vehicle_document_id')
            : pick('act', 'Гос. акт', 'act_document_id') + pick('tpEstate', 'Техпаспорт (недвижимость)', 'passport_document_id');
        const unit = n.kind === 'obj' ? n.institution.name : n.name;
        modal('Создание карточки ОЦ', `<div class="ihint">Обязательные документы собраны. Сбор остальных документов продолжается.</div>
      <div class="iform-grid cod-modal">
        <label class="ifield"><span>Объект оценки *</span><select class="select" data-oc-kind><option value="estate" ${kind === 'estate' ? 'selected' : ''}>Недвижимое</option><option value="movable" ${kind === 'movable' ? 'selected' : ''}>Движимое</option></select></label>
        <label class="ifield"><span>Тип ОЦ * — зависит от «Объект оценки»</span><select class="select" data-oc-type>${ocTypeOptions(kind, kind === 'movable' ? 13006 : 13000)}</select></label>
        ${field('Учреждение — подставлено', unit, true)}
        ${field('Ответственный оператор ЦОД — подставлено', n.operator, true)}
        <div class="ifield wide"><span>Документы для карточки ОЦ — одна пара на одну карточку</span></div>${docsHTML}
      </div>
      <div class="cod-oc-after">${chipHTML('В заполнении', { tone: 'amber', dot: true })} <span class="muted">— статус новой карточки ОЦ</span></div>
      <table class="itbl dtbl-grid cod-who"><thead><tr><th>Карточку ОЦ создают из карточки</th><th>Учреждение в карточке ОЦ</th></tr></thead><tbody>
        <tr><td>учреждения</td><td>наименование учреждения</td></tr><tr><td>подведомственного</td><td>наименование подведомственного</td></tr><tr><td>объекта подведомственного</td><td>наименование подведомственного</td></tr></tbody></table>
      <div class="ihint">После создания: статус в разделе «Учреждения» — «Создана карточка ОЦ»; пока сбор не завершён — признак «Сбор документов продолжается»; в карточке появляется кнопка «Перейти в карточку ОЦ».</div>`, 'Создать карточку ОЦ', async (back) => {
            const objectKind = back.querySelector('[data-oc-kind]').value;
            const body = { object_kind: objectKind, type_id: +back.querySelector('[data-oc-type]').value };
            back.querySelectorAll('[data-oc-doc]').forEach((x) => { body[x.dataset.ocDoc] = +x.value; });
            try {
                const id = await ensureNodeId(n.key);
                const v = await apiPost(`/cod/nodes/${id}/cards`, body);
                applyView(n.key, v);
                host.toast(`Карточка ОЦ создана в разделе «${objectKind === 'movable' ? 'Движимое' : 'Недвижимое'}»`, 'ok');
                render();
                return null;
            }
            catch (err) {
                fail('Карточка ОЦ не создана')(err);
                return err.message || 'Карточка ОЦ не создана';
            }
        }, { wide: true });
    }
    async function addDocs(ownerKey, list) {
        if (!list.length || !ownerKey)
            return;
        const shownKey = state.selected;
        const ok = list.filter(({ f, type }) => {
            const msg = formatRefusal(f, type);
            if (msg) {
                host.toast(msg, 'warn');
                return false;
            }
            if (isUploadTooLarge(f)) {
                host.toast(`${f.name}: файл больше ${MAX_UPLOAD_MB} МБ`, 'warn');
                return false;
            }
            return true;
        });
        if (!ok.length)
            return;
        const was = !!(entryOf(ownerKey).card && entryOf(ownerKey).card.requiredSet);
        host.toast(`Загружаем: ${ok.length}`, 'info');
        let done = 0;
        try {
            const nodeId = await ensureNodeId(ownerKey);
            const used = [];
            let view = null;
            for (const { f, type } of ok) {
                const base = nameFromFile(f.name) || 'Документ';
                const name = freeName(base, [...await takenNames(base), ...used]);
                used.push(name);
                const doc = await createDocument({ name, kindId: docType(type).kindId });
                await attachFile(doc.id, f);
                view = await apiPost(`/cod/nodes/${nodeId}/documents/${doc.id}`, {});
                done += 1;
            }
            const e = applyView(ownerKey, view);
            if (shownKey && shownKey !== ownerKey)
                loadView(shownKey, true);
            host.toast(was || !e.card.requiredSet ? `Загружено: ${done}` : 'Обязательные документы собраны — можно создать карточку ОЦ', 'ok');
        }
        catch (err) {
            fail(done ? `Загружено ${done} из ${ok.length}` : 'Документ не загружен')(err);
            if (done)
                loadView(ownerKey, true);
        }
        if (alive)
            render();
    }
    const dropOff = installDropTargets(scope.root, () => {
        const e = state.view === 'card' && current();
        if (!e)
            return [];
        const n = e.card;
        return [{
                id: 'docs', title: `Документы: ${n.name}`, targets: DOC_TYPES.map((t) => {
                    const count = n.docs.filter((d) => d.type === t.code).length;
                    return {
                        id: t.code, icon: count ? 'into' : 'new', label: t.name, accept: acceptFor(t.kindId, t.name),
                        why: isPdfOnlyKind(t.kindId, t.name) ? translate('attach.pdfOnlyKind') : '',
                        sub: [t.required ? 'обязательный' : '', count ? `уже ${count}` : 'пока пусто'].filter(Boolean).join(' · '),
                        onFiles: (accepted) => addDocs(n.key, accepted.map((f) => ({ f, type: t.code }))),
                    };
                }),
            }];
    });
    if (!data.tree)
        loadTree();
    if (!data.codes.length)
        loadDictionaries();
    ensureInstitutions().then(repaint, () => { });
    ensureStaffSources().then(repaint, (err) => reportLoadFailure('пользователи', err));
    const onHash = () => { if (alive && parse().query.node && parse().query.node !== state.selected)
        schedule(); };
    window.addEventListener('hashchange', onHash);
    render();
    return {
        onRoute() { if (alive)
            schedule(); },
        destroy() { closeTree(); alive = false; repaint = () => { }; dropOff(); window.removeEventListener('hashchange', onHash); },
    };
}
