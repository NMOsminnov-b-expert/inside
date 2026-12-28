import { t as translate } from '../../../../localization/index.js';
import { docTone } from '../../../../kernel/docTone.js';
import { esc } from '../../../../kernel/dom.js';
import { photoOi, scopedPhotoPages, VS } from './state.js';
import { DOC_TYPES, PHOTO_CAT } from '../../data/dictionaries.js';
import { docKey, isDocExpanded, docFileRows, needsDocFiles, splitArchived, ARCHIVE_GROUP_KEY, sidebarWidthFor, SIDEBAR_MIN, photoCatGroups, photoGroupKey, } from '../../../../kernel/docTree.js';
import { mediaIcons } from '../../../../kernel/mediaIcons.js';
import { canEditDocument, archivedBadgeHTML } from '../../../../kernel/documentForm.js';
import { canAttachTo } from './doc.js';
import { isCardReadOnly } from '../../../../kernel/cardReadOnly.js';
import { thumbUrl } from '../../../../kernel/photoSize.js';
import { codDocsOf, codActionHTML, codOpenHTML, COD_SCOPE } from '../../../../kernel/codDocs.js';
function allDocs(rec) {
    const out = (rec.docs || []).map((d) => ({ scope: 'oc', owner: 'oc', label: rec.scopeLabel || translate('cards.assessmentAbbreviation'), doc: d }));
    (rec.oi || []).forEach((oi) => {
        (oi.docs || []).forEach((d) => out.push({
            scope: oi.id,
            owner: 'lit',
            oi,
            label: oi.letter ? `${translate('cards.ui.unitShort')} ${oi.letter}` : (oi.name || 'ОИ'),
            doc: d,
        }));
    });
    return out;
}
const OWNER_EDGE = { oc: 'blue', lit: 'violet', cod: 'teal' };
function codItems(rec) {
    return codDocsOf(rec)
        .map((d) => ({ scope: COD_SCOPE, owner: 'cod', doc: d }));
}
const isOpenDoc = (x, active) => !!active && active.scope === x.scope && String(active.id) === String(x.doc.id);
function fileRowsHTML(x, on) {
    const { state, rows } = docFileRows(x.doc, on);
    if (state === 'loading' || needsDocFiles(x.doc))
        return `<div class="vsb-file-wait" role="status">${translate('cards.tree.loading')}</div>`;
    if (state === 'empty')
        return '';
    return rows.map((r) => {
        const kind = translate(`cards.tree.kind.${r.kind}`);
        const sub = r.pages ? `${kind} · ${translate('cards.tree.pages', { value1: r.pages })}` : kind;
        return `<button class="vsb-file ${r.on ? 'on' : ''}" data-vsb-file="${esc(x.scope)}|${esc(x.doc.id)}|${r.index}" data-glide-key="f|${esc(x.scope)}|${esc(x.doc.id)}|${r.index}"${r.on ? ' aria-current="true"' : ''} title="${esc(r.name)}">
      <span class="vsb-file-ico" data-kind="${r.kind}" aria-hidden="true"></span>
      <span class="vsb-main"><b>${esc(r.name)}</b><span class="vsb-sub">${esc(sub)}</span></span>
    </button>`;
    }).join('');
}
function docItemHTML(ctx, x, active) {
    const on = isOpenDoc(x, active);
    const pages = x.doc.pages ? x.doc.pages.length : null;
    const key = docKey(x.scope, x.doc.id);
    const hasFile = !!(x.doc.file || (x.doc.files && x.doc.files.length));
    const open = hasFile && isDocExpanded(ctx.ui.vsbOpen, key, on);
    const branch = `vsb-f-${String(key).replace(/[^\w-]/g, '_')}`;
    const count = x.doc.files && x.doc.files.length > 1 ? x.doc.files.length : null;
    const cod = x.owner === 'cod';
    const sub = [x.doc.type, x.doc.date || '', count ? translate('cards.tree.files', { value1: count }) : ''].filter(Boolean).join(' · ');
    const editable = !cod && !isCardReadOnly(ctx.rec) && canAttachTo(x.doc) && canEditDocument(x.doc, ctx.rec);
    return `<div class="vsb-node vsb-edge ${open ? 'open' : ''}${on ? ' cur' : ''}${x.doc.archived ? ' archived' : ''}" data-edge="${docTone(x.doc.kindId, x.doc.type)}" data-glide-key="d|${esc(x.scope)}|${esc(x.doc.id)}">
    <div class="vsb-node-row">
      ${hasFile ? `<button class="vsb-caret" data-vsb-tree="${esc(key)}" aria-expanded="${open}"${open ? ` aria-controls="${branch}"` : ''}
        aria-label="${translate(open ? 'cards.tree.hideFiles' : 'cards.tree.showFiles')}" title="${translate(open ? 'cards.tree.hideFiles' : 'cards.tree.showFiles')}"></button>`
        : '<span class="vsb-caret-gap" aria-hidden="true"></span>'}
      <button class="vsb-item ${on ? 'on' : ''}" data-vsb-doc="${esc(x.scope)}|${esc(x.doc.id)}"${on ? ' aria-current="true"' : ''} title="${esc(x.doc.name)}">
        <span class="vsb-main"><b>${esc(x.doc.name)}</b>${sub || x.doc.archived ? `<span class="vsb-sub">${esc(sub)}${x.doc.archived ? ` ${archivedBadgeHTML()}` : ''}</span>` : ''}</span>
        ${pages ? `<span class="vsb-count">${pages}</span>` : ''}
      </button>
      ${editable ? `<button class="vsb-edit" data-vsb-edit="${esc(x.scope)}|${esc(x.doc.id)}" title="${esc(translate('cards.editDocument'))}" aria-label="${esc(translate('cards.editDocument'))}: ${esc(x.doc.name)}">${mediaIcons.edit}</button>` : ''}
    </div>
    ${cod ? `<div class="vsb-cod-act">${codActionHTML(ctx.rec, x.doc)}</div>` : ''}
    ${open ? `<div class="vsb-files" id="${branch}" role="group"${needsDocFiles(x.doc) || x.doc.filesState === 'loading' ? ` data-vsb-load="${esc(key)}"` : ''}>${fileRowsHTML(x, on)}</div>` : ''}
  </div>`;
}
function docGroups(rec) {
    const { live: items, archived } = splitArchived(allDocs(rec), (x) => x.doc);
    const known = DOC_TYPES.filter((t) => items.some((x) => x.doc.type === t));
    const rest = [...new Set(items.map((x) => x.doc.type))].filter((t) => !DOC_TYPES.includes(t));
    const groups = [...known, ...rest].map((type) => ({ type, group: items.filter((x) => x.doc.type === type) }));
    if (archived.length)
        groups.push({ type: translate('cards.archiveGroup'), group: archived, archive: true });
    return groups;
}
export function docOrder(rec) {
    return docGroups(rec).flatMap(({ group }) => group.map((x) => ({ scope: x.scope, id: x.doc.id, doc: x.doc })));
}
function foldGroupHTML(ctx, key, title, n, body, { edge = '', extra = '', active = false } = {}) {
    const open = isDocExpanded(ctx.ui.vsbOpen, key, true) || active;
    const branch = `vsb-g-${String(key).replace(/[^\w-]/g, '_')}`;
    return `<div class="vsb-group vsb-fold ${open ? 'open' : ''}"${edge ? ` data-edge="${edge}"` : ''}>
    <div class="vsb-fold-h">
      <button class="vsb-group-h vsb-pcat-h" data-vsb-pcat="${esc(key)}" aria-expanded="${open}"${open ? ` aria-controls="${branch}"` : ''}>
        <span class="vsb-caret-mini" aria-hidden="true"></span><span class="vsb-pcat-name" title="${esc(title)}">${esc(title)}</span><span class="vsb-group-n">${n}</span></button>
      ${extra}
    </div>
    ${open ? `<div class="vsb-fold-list" id="${branch}" role="group" aria-label="${esc(title)}">${body}</div>` : ''}
  </div>`;
}
function archiveGroupHTML(ctx, group, active) {
    const hasActive = group.some((x) => isOpenDoc(x, active));
    const open = isDocExpanded(ctx.ui.vsbOpen, ARCHIVE_GROUP_KEY, hasActive);
    return `<div class="vsb-group vsb-archive ${open ? 'open' : ''}">
    <button class="vsb-group-h vsb-archive-h" data-vsb-tree="${ARCHIVE_GROUP_KEY}" aria-expanded="${open}">
      <span class="vsb-caret-mini" aria-hidden="true"></span>${esc(translate('cards.archiveGroup'))}<span class="vsb-group-n">${group.length}</span></button>
    ${open ? group.map((x) => docItemHTML(ctx, x, active)).join('') : ''}
  </div>`;
}
function docsSection(ctx, active) {
    ctx.ui.vsbOpen = ctx.ui.vsbOpen || new Map();
    const rec = ctx.rec;
    const { live, archived } = splitArchived(allDocs(rec), (x) => x.doc);
    const out = [];
    const push = (key, title, items, edge, extra = '') => {
        if (!items.length)
            return;
        out.push(foldGroupHTML(ctx, key, title, items.length, items.map((x) => docItemHTML(ctx, x, active)).join(''), { edge, extra, active: items.some((x) => isOpenDoc(x, active)) }));
    };
    push('vsb-own|oc', rec.docsTitle && rec.noPhotos ? rec.docsTitle : translate('cards.vsb.ocCard'), live.filter((x) => x.owner === 'oc'), OWNER_EDGE.oc);
    (rec.oi || []).forEach((oi) => push(`vsb-own|${oi.id}`, oi.letter ? translate('cards.vsb.letter', { value1: oi.letter }) : (oi.name || 'ОИ'), live.filter((x) => x.scope === oi.id), OWNER_EDGE.lit));
    const cod = codItems(rec);
    if (cod.length) {
        const node = cod[0].doc.node;
        push('vsb-own|cod', `${translate('cards.cod.pill')} · ${node.name || ''}`, cod, OWNER_EDGE.cod, codOpenHTML(node));
    }
    if (archived.length)
        out.push(archiveGroupHTML(ctx, archived, active));
    return out.length ? out.join('') : `<div class="vsb-empty">${translate('cards.noDocumentsYet')}</div>`;
}
function activePhoto(ctx) {
    if (!ctx.ui.viewer || ctx.ui.viewer.mode !== 'photo')
        return null;
    const oi = photoOi(ctx);
    if (!oi)
        return null;
    const page = (VS.photos[oi.id] || {}).page || 1;
    const p = scopedPhotoPages(ctx)[page - 1];
    return p ? { oiId: String(oi.id), cat: p.cat, i: p.i } : null;
}
function photosSection(ctx) {
    ctx.ui.vsbOpen = ctx.ui.vsbOpen || new Map();
    const act = activePhoto(ctx);
    const noun = translate('cards.ui.photoNoun');
    const rows = [];
    (ctx.rec.oi || []).forEach((oi) => {
        const groups = photoCatGroups(oi, PHOTO_CAT, translate('cards.phone.noCategory'));
        if (!groups.length)
            return;
        const label = oi.letter ? `${translate('cards.ui.unitShort')} ${oi.letter} · ${oi.name}` : (oi.name || 'ОИ');
        rows.push(`<div class="vsb-group vsb-lit">${esc(label)}</div>`);
        groups.forEach(({ cat, items }) => {
            const key = photoGroupKey(oi.id, cat);
            const open = isDocExpanded(ctx.ui.vsbOpen, key, true);
            const branch = `vsb-p-${String(key).replace(/[^\w-]/g, '_')}`;
            rows.push(`<div class="vsb-pcat ${open ? 'open' : ''}">
        <button class="vsb-group-h vsb-pcat-h" data-vsb-pcat="${esc(key)}" aria-expanded="${open}"${open ? ` aria-controls="${branch}"` : ''}>
          <span class="vsb-caret-mini" aria-hidden="true"></span><span class="vsb-pcat-name">${esc(cat)}</span><span class="vsb-group-n">${items.length}</span></button>
        ${open ? `<div class="vsb-pcat-list" id="${branch}" role="group" aria-label="${esc(cat)}">${items.map(({ i, file }) => {
                const on = !!act && act.oiId === String(oi.id) && act.cat === cat && act.i === i;
                return `<button class="vsb-item vsb-photo ${on ? 'on' : ''}" data-vsb-photo="${esc(oi.id)}|${esc(cat)}:${i}"${on ? ' aria-current="true"' : ''}>
            <span class="vsb-thumb"${file ? ` style="background-image:url('${thumbUrl(file.dataUrl)}')"` : ''}></span>
            <span class="vsb-main"><b>${noun} ${i + 1}</b>${file && file.name ? `<span class="vsb-sub">${esc(file.name)}</span>` : ''}</span>
          </button>`;
            }).join('')}</div>` : ''}
      </div>`);
        });
    });
    return rows.length ? rows.join('') : `<div class="vsb-empty">${translate('cards.noPhotosYet')}</div>`;
}
export function viewerSidebarHTML(ctx, mode) {
    if (!ctx.ui.viewerSidebar)
        return '';
    const active = ctx.ui.viewerDoc;
    const showDocs = mode === 'doc' || mode === 'compare';
    const showPhotos = (mode === 'photo' || mode === 'compare') && !ctx.rec.noPhotos;
    const width = sidebarWidthFor(0);
    return `<div class="vsb" data-vsb data-vsb-mode="${esc(mode || '')}" style="width:${width}px">
    <div class="vsb-head">${translate('cards.select')}<button class="tool-btn" data-vsb-close title="${translate('cards.close')}" aria-label="${translate('cards.close')}">×</button></div>
    <div class="vsb-body">
      ${showDocs ? `<div class="vsb-sec">${esc(ctx.rec.docsTitle || translate('cards.assessmentDocuments'))}</div>${docsSection(ctx, active)}` : ''}
      ${showPhotos ? `<div class="vsb-sec">${translate('cards.photosByLetter')}</div>${photosSection(ctx)}` : ''}
    </div>
    <div class="vsb-grip" data-vsb-grip role="separator" aria-orientation="vertical" tabindex="0"
      aria-valuemin="${SIDEBAR_MIN}" aria-valuenow="${width}" aria-label="${esc(translate('cards.sidebarResize'))}" title="${esc(translate('cards.sidebarResize'))}"></div>
  </div>`;
}
