import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { thumbUrl } from './photoSize.js';
const EXT_KIND = { pdf: 'pdf', xls: 'xls', xlsx: 'xls', csv: 'xls', doc: 'doc', docx: 'doc', jpg: 'img', jpeg: 'img', png: 'img', webp: 'img', heic: 'img', tif: 'img', tiff: 'img' };
export function fileTypeHTML(file) {
    const name = (file && file.name) || '';
    const mime = (file && file.mime) || '';
    let ext = (/\.([a-z0-9]{2,5})$/i.exec(name) || [])[1] || '';
    ext = ext.toLowerCase();
    if (!ext || !EXT_KIND[ext]) {
        const byMime = mime === 'application/pdf' ? 'pdf' : mime.startsWith('image/') ? 'jpg'
            : /spreadsheet|excel|csv/.test(mime) ? 'xlsx' : /word/.test(mime) ? 'docx' : '';
        if (byMime)
            ext = byMime;
    }
    const kind = EXT_KIND[ext] || 'other';
    const label = !file ? '—' : (ext || 'file').slice(0, 4).toUpperCase();
    return `<span class="vpk-ft vpk-ft-${kind}" aria-hidden="true">${esc(label)}</span>`;
}
const metaOf = (x) => [x.type, x.pages ? t('viewer.pick.pages', { value1: x.pages }) : '', x.date].filter(Boolean).join(' · ');
const SEARCH_ICON = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13 13l4 4"/></svg>';
const HALF_ICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M10 4v12"/></svg>';
const CLOSE_ICON = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l8 8M14 6l-8 8"/></svg>';
const EDIT_ICON = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16H4v-3z"/></svg>';
const PLUS_ICON = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>';
const LINK_ICON = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M8 12l4-4M6.5 9.5l-2 2a2.5 2.5 0 0 0 3.5 3.5l2-2M13.5 10.5l2-2A2.5 2.5 0 0 0 12 5l-2 2"/></svg>';
export function docPickerHTML({ items, current, canAdd, compare = false }) {
    const cur = items.find((x) => x.current) || current || null;
    const sections = [...new Map(items.filter((x) => !x.archived).map((x) => [x.section, x.sectionLabel])).entries()];
    const edit = (x) => (x.editable ? `<button type="button" class="vpk-act" data-vpick-edit="${esc(x.key)}" title="${esc(t('cards.editDocument'))}" aria-label="${esc(t('cards.editDocument'))}">${EDIT_ICON}</button>` : '');
    const files = (x) => (x.files && x.files.length ? `<div class="vpk-files">${x.files.map((f) => `<button type="button" class="vpk-file${f.on ? ' on' : ''}" data-vfile="${f.index}" title="${esc(f.name)}">${fileTypeHTML({ name: f.name })}<span class="vpk-tx"><b>${esc(f.name)}</b><span>${esc([f.kind ? f.kind.toUpperCase() : '', f.pages ? t('viewer.pick.pages', { value1: f.pages }) : ''].filter(Boolean).join(' · '))}</span></span></button>`).join('')}</div>` : '');
    const row = (x, i) => `<div class="vpk-it${x.current ? ' cur' : ''}${x.archived ? ' arch' : ''}" style="--i:${i}" data-edge="${esc(x.tone || 'slate')}" data-vpk-item data-vpk-sec="${esc(x.section)}" data-vpk-text="${esc(`${x.name} ${x.type} ${x.file ? x.file.name : ''}`.toLowerCase())}">
      <div class="vpk-row">
        <button type="button" class="vpk-open" data-vaddtab="${esc(x.key)}">${fileTypeHTML(x.file)}<span class="vpk-tx"><b>${esc(x.name || x.type)}</b><span>${esc(metaOf(x))}</span></span></button>
        ${x.current ? `<span class="vpk-now">● ${esc(t('viewer.pick.onScreen'))}</span>` : ''}
        ${x.archived && (x.open || x.current) ? `<span class="vpk-arch">${esc(t('viewer.pick.archived'))}</span>` : ''}
        <span class="vpk-side">
          ${edit(x)}
          ${compare || x.current ? '' : `<button type="button" class="vpk-act" data-vpick-cmp="${esc(x.key)}" title="${esc(t('viewer.pick.toHalf'))}" aria-label="${esc(t('viewer.pick.toHalf'))}">${HALF_ICON}</button>`}
          ${x.open && !x.current ? `<button type="button" class="vpk-act" data-vtabclose="${esc(x.key)}" title="${esc(t('viewer.pick.close'))}" aria-label="${esc(t('viewer.pick.close'))}">${CLOSE_ICON}</button>` : ''}
        </span>
      </div>
      ${x.current ? files(x) : ''}
    </div>`;
    let n = 0;
    const open = items.filter((x) => x.open || x.current);
    const rest = items.filter((x) => !x.open && !x.current);
    const live = rest.filter((x) => !x.archived);
    const TONE_ORDER = ['teal', 'amber', 'blue', 'violet', 'green', 'rose', 'slate'];
    const rank = (type) => {
        const x = live.find((i) => (i.type || '—') === type);
        const r = TONE_ORDER.indexOf((x && x.tone) || 'slate');
        return (r < 0 ? 9 : r) * 2 + (/^проч/i.test(type) ? 1 : 0);
    };
    const types = [...new Set(live.map((x) => x.type || '—'))].sort((a, b) => rank(a) - rank(b));
    const head = (key, label, tone, count) => `<div class="vpk-g" data-vpk-group="${esc(key)}"${tone ? ` data-edge="${esc(tone)}"` : ''}>${tone ? '<i class="vpk-dot" aria-hidden="true"></i>' : ''}${esc(label)}<span class="vpk-gn">${count}</span></div>`;
    const archived = rest.filter((x) => x.archived);
    const groups = [
        open.length ? head('open', t('viewer.pick.open'), '', open.length) + open.map((x) => row(x, n++)).join('') : '',
        ...types.map((type) => {
            const list = live.filter((x) => (x.type || '—') === type);
            return head(`t:${type}`, type, list[0].tone || 'slate', list.length) + list.map((x) => row(x, n++)).join('');
        }),
        archived.length ? head('archive', t('cards.archiveGroup'), '', archived.length) + archived.map((x) => row(x, n++)).join('') : '',
    ].join('');
    const chips = sections.length > 1
        ? `<div class="vpk-chips"><button type="button" class="vpk-chip on" data-vpk-chip="">${esc(t('viewer.pick.all'))} · ${items.length}</button>${sections.map(([sec, label]) => `<button type="button" class="vpk-chip" data-vpk-chip="${esc(sec)}">${esc(label)} · ${items.filter((x) => x.section === sec).length}</button>`).join('')}</div>`
        : '';
    const btnName = cur ? (cur.file && cur.file.name) || cur.name || cur.type : t('cards.chooseDocument');
    const btnMeta = cur ? metaOf(cur) : '';
    return `<div class="vpk" data-vpk>
    <button type="button" class="vpk-btn" data-vp-doc title="${esc(btnName)}"><span class="vpk-burger" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h12M4 10h12M4 14h12"/></svg></span>${fileTypeHTML(cur && cur.file)}<span class="vpk-nm"><b>${esc(btnName)}</b>${btnMeta ? `<span>${esc(btnMeta)}</span>` : ''}</span></button>
    <div class="vpk-pop" role="dialog" aria-label="${esc(t('cards.documents'))}">
      <div class="vpk-h">${pickerSearchHTML(t('viewer.pick.search'))}</div>
      ${chips}
      <div class="vpk-list">${groups}<div class="vpk-none" hidden>${esc(t('viewer.pick.none'))}</div></div>
      ${canAdd ? `<div class="vpk-f"><button type="button" class="vpk-b p" data-attach-default>${PLUS_ICON}${esc(t('cards.attachFile'))}</button><button type="button" class="vpk-b" data-link-existing>${LINK_ICON}${esc(t('cards.linkExisting'))}</button></div>` : ''}
    </div>
  </div>`;
}
export function pickerSearchHTML(label) {
    return `<label class="vpk-q">${SEARCH_ICON}<input type="search" data-vpk-q data-no-unsaved aria-label="${esc(label)}" placeholder="${esc(label)}" autocomplete="off"><kbd>/</kbd></label>`;
}
export function filterPicker(box) {
    const q = (box.querySelector('[data-vpk-q]')?.value || '').trim().toLowerCase();
    const sec = box.querySelector('.vpk-chip.on')?.dataset.vpkChip || '';
    let shown = 0;
    box.querySelectorAll('[data-vpk-item]').forEach((it) => {
        const ok = (!sec || it.dataset.vpkSec === sec) && (!q || it.dataset.vpkText.includes(q));
        it.hidden = !ok;
        if (ok)
            shown += 1;
    });
    box.querySelectorAll('.vpk-g').forEach((g) => {
        let n = g.nextElementSibling;
        let any = false;
        while (n && !n.classList.contains('vpk-g')) {
            if (n.matches('[data-vpk-item]') && !n.hidden)
                any = true;
            n = n.nextElementSibling;
        }
        g.hidden = !any;
    });
    const none = box.querySelector('.vpk-none');
    if (none)
        none.hidden = shown > 0;
    return shown;
}
export function photoPickerHTML({ owners, current, movable = false }) {
    const allLabel = t(movable ? 'viewer.pick.allPhotos' : 'cards.ui.allUnitPhotos');
    const noun = t('cards.ui.photoNoun');
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const all = owners.reduce((n, o) => n + o.cats.reduce((m, c) => m + c.items.length, 0), 0);
    const thumb = (file, cls = 'vpk-ph') => `<span class="${cls}"${file ? ` style="background-image:url('${esc(thumbUrl(file.dataUrl))}')"` : ''} aria-hidden="true"></span>`;
    let n = 0;
    const body = owners.map((o) => {
        const total = o.cats.reduce((m, c) => m + c.items.length, 0);
        const allRow = `<div class="vpk-it" style="--i:${n++}" data-edge="slate" data-vpk-item data-vpk-sec="${esc(o.id)}" data-vpk-text="${esc(`${o.label} ${allLabel}`.toLowerCase())}">
        <div class="vpk-row"><button type="button" class="vpk-open" data-vpick-photo="${esc(o.id)}|*">${thumb(o.cats[0] && o.cats[0].items[0] && o.cats[0].items[0].file, 'vpk-ph vpk-ph-all')}<span class="vpk-tx"><b>${esc(allLabel)}</b><span>${esc(owners.length > 1 ? `${o.label} · ${total}` : String(total))}</span></span></button></div></div>`;
        return allRow + o.cats.map((c) => `<div class="vpk-g" data-vpk-group="${esc(o.id)}|${esc(c.cat)}"><i class="vpk-dot" aria-hidden="true"></i>${esc(owners.length > 1 ? `${o.label} · ${c.cat}` : c.cat)}<span class="vpk-gn">${c.items.length}</span></div>`
            + c.items.map((x) => `<div class="vpk-it${x.on ? ' cur' : ''}" style="--i:${n++}" data-edge="teal" data-vpk-item data-vpk-sec="${esc(o.id)}" data-vpk-text="${esc(`${c.cat} ${x.file ? x.file.name : ''} ${noun} ${x.i + 1}`.toLowerCase())}">
          <div class="vpk-row"><button type="button" class="vpk-open" data-vpick-photo="${esc(o.id)}|${esc(c.cat)}:${x.i}">${thumb(x.file)}<span class="vpk-tx"><b>${esc(cap(noun))} ${x.i + 1}</b><span>${esc(x.file && x.file.name ? x.file.name : c.cat)}</span></span></button>
          ${x.on ? `<span class="vpk-now">● ${esc(t('viewer.pick.onScreen'))}</span>` : ''}</div></div>`).join('')).join('');
    }).join('');
    const chips = owners.length > 1
        ? `<div class="vpk-chips"><button type="button" class="vpk-chip on" data-vpk-chip="">${esc(t('viewer.pick.all'))} · ${all}</button>${owners.map((o) => `<button type="button" class="vpk-chip" data-vpk-chip="${esc(o.id)}">${esc(o.label)} · ${o.cats.reduce((m, c) => m + c.items.length, 0)}</button>`).join('')}</div>`
        : '';
    const title = current ? `${cap(noun)} ${current.i + 1} · ${current.cat}` : t('cards.noPhotosYet');
    const meta = current ? [current.owner, `${current.n} / ${current.total}`].filter(Boolean).join(' · ') : '';
    return `<div class="vpk" data-vpk>
    <button type="button" class="vpk-btn" data-vp-doc title="${esc(title)}"><span class="vpk-burger" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h12M4 10h12M4 14h12"/></svg></span>${thumb(current && current.file, 'vpk-ph vpk-ph-btn')}<span class="vpk-nm"><b>${esc(title)}</b>${meta ? `<span>${esc(meta)}</span>` : ''}</span></button>
    <div class="vpk-pop" role="dialog" aria-label="${esc(t('cards.photo'))}">
      <div class="vpk-h">${pickerSearchHTML(t('viewer.pick.searchPhoto'))}</div>
      ${chips}
      <div class="vpk-list">${body || `<div class="vpk-none">${esc(t('cards.noPhotosYet'))}</div>`}<div class="vpk-none" hidden>${esc(t('viewer.pick.none'))}</div></div>
    </div>
  </div>`;
}
