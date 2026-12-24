import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { apiGet } from '../../kernel/api.js';
import { tabsHTML } from '../../kernel/tabs.js';
import { groupHeadHTML, ringHTML } from '../../kernel/phoneKit.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { isLive, assignedItems, docsForVisit, isoDay } from '../../kernel/phoneInspections.js';
import { visitData, visitNow, visitHeadHTML, visitFootHTML, visitState, visitUnavailable, bindVisit } from '../../kernel/phoneVisit.js';
import { itemState, inlineFieldsHTML, bindVisitFields } from '../../kernel/phoneVisitFields.js';
import { canAttachPhotos } from '../../kernel/phonePhotos.js';
import { uploadPhotoFiles } from '../../kernel/photoMove.js';
import { photoCategories, pickFile, uploadCardFile, serverFileOf } from '../../kernel/fileUpload.js';
import { openLightbox } from '../../kernel/lightbox.js';
const itemLabel = (oi) => [oi.letter, oi.name].filter(Boolean).join(' · ') || String(oi.id);
const taskTabs = (tab, item) => tabsHTML({
    items: item ? [{ key: 'item', label: t('cards.phone.details') }, { key: 'photo', label: t('cards.photo') }]
        : [{ key: 'task', label: t('insp.task') }, { key: 'docs', label: t('cards.documents') }],
    attr: 'data-iv-part', active: tab, label: t('shell.cardSections'),
});
const loading = () => skeletonHTML({ key: 'inspector', lines: true, rows: 5 });
function itemRows(d, items) {
    if (!items.length)
        return '';
    return groupHeadHTML(t('visit.sumItems'), items.length) + `<div class="ps-gl">${items.map((oi) => {
        const { progress } = itemState(d, oi, d.visit.card.type?.code);
        const hint = progress.m ? t('visit.f.filled', { n: progress.n, m: progress.m }) : [t('cards.photo'), t('visit.f.note')].join(' · ');
        return `<button type="button" class="ps-r" data-iv-item="${esc(oi.id)}">${progress.m ? ringHTML(progress.n, progress.m) : ''}<span class="ps-tx"><b>${esc(itemLabel(oi))}</b><small>${esc(hint)}</small></span>
      ${progress.req ? `<small class="iv-amber-t">${esc(t('visit.f.reqLeft', { n: progress.req }))}</small>` : ''}<span class="ps-ch">›</span></button>`;
    }).join('')}</div>`;
}
async function showPhotos(root, d, oi, toast, onChange) {
    const { card } = d.visit;
    const [record, categories] = await Promise.all([apiGet(`/cards/${card.id}`), photoCategories(card.type.code)]);
    if (!root.isConnected)
        return;
    const allowed = isLive(d.visit) && canAttachPhotos({ id: card.id, statusId: record.status?.id, canAttach: record.can_attach });
    const shots = (record.documents || []).filter((doc) => doc.is_photo && String(doc.card_item_id) === String(oi.id) && doc.url);
    const gallery = shots.map((doc) => ({ src: doc.url, title: doc.category?.name || doc.name, sub: itemLabel(oi) }));
    root.innerHTML = `${allowed ? `<div class="iv-photo-tools"><select class="select" aria-label="${esc(t('cards.category'))}">
    <option value="">${esc(t('cards.category'))}</option>${categories.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
    <button type="button" class="btn btn-primary" data-iv-photo-add disabled>${esc(t('insp.addPhotos'))}</button></div>` : ''}
    ${gallery.length ? `<div class="iv-gallery">${gallery.map((x, i) => `<button type="button" data-iv-photo="${i}"><img src="${esc(x.src)}" loading="lazy" alt="${esc(x.title)}">${esc(x.title)}</button>`).join('')}</div>` : `<p class="muted">${esc(t('mobile.task.noPhotos'))}</p>`}`;
    root.querySelectorAll('[data-iv-photo]').forEach((b) => {
        b.onclick = () => openLightbox({ items: gallery, index: Number(b.dataset.ivPhoto) });
    });
    if (!allowed)
        return;
    const add = root.querySelector('[data-iv-photo-add]');
    const select = root.querySelector('select');
    select.onchange = () => { add.disabled = !select.value; };
    add.onclick = async () => {
        const categoryId = Number(select.value);
        if (!categoryId || add.disabled)
            return;
        add.disabled = select.disabled = true;
        try {
            const files = await pickFile('image/*', { multiple: true });
            if (!files || !root.isConnected)
                return;
            const candidates = shots.filter((x) => Number(x.category?.id) === categoryId).map((x) => ({ name: x.name, file: serverFileOf(x) }));
            const result = await uploadPhotoFiles({ toast }, files, {
                upload: (file) => uploadCardFile(card.id, file, { cardItemId: oi.id, categoryId, docDate: isoDay() }),
                add: (doc) => candidates.push({ name: doc.name, file: serverFileOf(doc) }),
                candidates: () => candidates,
            });
            if (result?.uploaded.length)
                onChange();
        }
        catch (e) {
            toast(e.message || t('visit.actionError'), 'warn');
        }
        finally {
            add.disabled = select.disabled = false;
        }
    };
}
export function createVisitReader(root, toast, onChange) {
    let active;
    let part = 'task';
    let itemId;
    let seq = 0;
    const retry = (box, error, load) => {
        if (!box.isConnected)
            return;
        box.innerHTML = loadErrorHTML(error, { retryAttr: 'data-iv-read-again', className: 'card card-pad' });
        const button = box.querySelector('[data-iv-read-again]');
        if (button)
            button.onclick = load;
    };
    function render() {
        if (!root.isConnected || !active)
            return;
        const d = visitNow(active.card.id, active.id);
        if (d === undefined) {
            root.innerHTML = loading();
            return;
        }
        if (!d) {
            root.innerHTML = visitUnavailable();
            root.querySelector('[data-iv-retry]').onclick = load;
            return;
        }
        const { visit } = d;
        const items = assignedItems(visit, (d.summary?.items || []).map((x) => ({ ...x, id: x.card_item_id })));
        const oi = items.find((x) => String(x.id) === itemId);
        if (itemId && !oi) {
            itemId = null;
            part = 'task';
        }
        const st = visitState(visit);
        const movable = ['Vehicles', 'Mechanisms'].includes(visit.card.type?.code);
        const title = oi ? itemLabel(oi) : (movable && items.length === 1 && items[0].name) || visit.card.title || visit.card.address || visit.card.reg_no || visit.card.type?.name;
        root.innerHTML = `<header class="iv-reader-head">
      ${oi ? `<button type="button" class="btn btn-ghost btn-sm" data-iv-part="task">‹ ${esc(t('insp.task'))}</button>` : ''}
      <div class="iv-heading"><small>${esc(visit.card.type?.name)}</small><b>${esc(title)}</b></div><span class="iv-st" style="--c:var(--tone-${st.tone})">${esc(st.label)}</span>
      ${taskTabs(part, oi)}</header><div class="iv-detail"></div>`;
        root.querySelectorAll('[data-iv-part]').forEach((btn) => {
            btn.onclick = () => {
                part = btn.dataset.ivPart;
                if (part === 'task')
                    itemId = null;
                root.scrollTop = 0;
                render();
            };
        });
        const box = root.querySelector('.iv-detail');
        const ctx = { rec: { id: visit.card.id, oi: items }, route: { query: { visit: visit.id } }, render, toast, oi, onVisitChange: onChange };
        if (part === 'docs') {
            box.innerHTML = loading();
            docsForVisit(visit.id).then((docs) => {
                if (!box.isConnected)
                    return;
                box.innerHTML = docs.length ? `<div class="ps-gl">${docs.map((doc) => `<a class="ps-r" href="#/docs/srv-${esc(doc.id)}"><span class="ps-tx"><b>${esc(doc.name)}</b><small>${esc([doc.kind?.name, doc.number].filter(Boolean).join(' · '))}</small></span></a>`).join('')}</div>` : `<p class="muted">${esc(t('visit.noFiles'))}</p>`;
            }).catch((e) => retry(box, e, render));
        }
        else if (part === 'photo') {
            box.innerHTML = loading();
            showPhotos(box, d, oi, toast, () => { if (box.isConnected)
                load(); onChange(); }).catch((e) => retry(box, e, render));
        }
        else if (oi) {
            box.innerHTML = inlineFieldsHTML(d, oi, visit.card.type?.code);
            bindVisitFields(ctx, box, d, { toast });
        }
        else {
            box.innerHTML = visitHeadHTML(d, { afterTask: itemRows(d, items) }) + visitFootHTML(d);
            box.querySelectorAll('[data-iv-item]').forEach((btn) => {
                btn.onclick = () => { itemId = btn.dataset.ivItem; part = 'item'; root.scrollTop = 0; render(); };
            });
            bindVisit(ctx, box, 'oc');
        }
    }
    async function load() {
        const mine = ++seq;
        root.innerHTML = loading();
        try {
            await visitData(active.card.id, { visitId: active.id, fresh: true });
            if (seq === mine)
                render();
        }
        catch (e) {
            if (seq === mine)
                retry(root, e, load);
        }
    }
    return {
        select(visit) {
            if (active?.id === visit?.id && active && active.version === visit.version)
                return;
            if (active?.id !== visit?.id) {
                itemId = null;
                part = 'task';
                root.scrollTop = 0;
            }
            active = visit;
            if (visit)
                load();
            else {
                seq++;
                root.innerHTML = `<div class="insp-empty"><p>${esc(t('visit.noWork'))}</p><a class="btn btn-primary" href="#/?v=trips">${esc(t('visit.myTrips'))}</a></div>`;
            }
        },
    };
}
