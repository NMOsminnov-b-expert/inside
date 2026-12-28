import { __css } from '../env.js';
await __css(new URL('./contacts.css', import.meta.url).href);
import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { apiGet, apiPost, apiPatch, apiDelete } from './api.js';
import { diffOps, withVersion, isStaleRecord, staleNotice } from './recordVersion.js';
import { confirmDialog, openModal } from './dialog.js';
import { showFailure } from './failure.js';
import { toast } from './toast.js';
import { INST_HREF } from './router.js';
const FIELDS = [
    { key: 'name', label: 'cards.contacts.f.name', max: 200 },
    { key: 'position', label: 'cards.contacts.f.position', max: 200 },
    { key: 'phone', label: 'cards.contacts.f.phone', type: 'tel', max: 50 },
    { key: 'email', label: 'cards.contacts.f.email', type: 'email', max: 200 },
    { key: 'note', label: 'cards.contacts.f.note', wide: true, max: 1000 },
];
export function formatPhone(raw) {
    if (/[,;]/.test(String(raw || '')))
        return String(raw).split(/[,;]/).map((p, i) => (i && !p.trim() ? '' : formatPhone(p))).join(', ');
    let d = String(raw || '').replace(/\D/g, '');
    if (!d)
        return String(raw || '').trim() === '+' ? '+' : '';
    if (/^9960\d/.test(d))
        d = '996' + d.slice(4);
    if (/^0\d{9}$/.test(d))
        d = '996' + d.slice(1);
    if (d.length === 9 && !String(raw).trim().startsWith('+'))
        d = '996' + d;
    if (d.startsWith('996')) {
        const n = d.slice(3, 12);
        return ['+996', n.slice(0, 3), n.slice(3, 6), n.slice(6, 9)].filter(Boolean).join(' ');
    }
    return '+' + d.slice(0, 15).replace(/(\d{1,3})(?=(\d{3})+$)/g, '$1 ');
}
export const displayPhone = (raw) => (/[a-zа-яё]/i.test(String(raw || '')) ? String(raw) : formatPhone(raw) || String(raw || ''));
export function phoneValid(v) {
    if (/[,;]/.test(String(v || '')))
        return String(v).split(/[,;]/).every((p) => !p.trim() || phoneValid(p));
    const d = String(v || '').replace(/\D/g, '');
    return !d || (d.startsWith('996') ? d.length === 12 : d.length >= 10 && d.length <= 15);
}
export const emailValid = (v) => !String(v || '').trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
const PLACEHOLDER = { phone: '+996 555 123 456', email: 'name@mail.kg' };
const isEmpty = (c) => !['name', 'position', 'phone', 'email'].some((k) => String(c[k] || '').trim());
const store = new Map();
const busyKeys = new Set();
const hosts = new Map();
let modal = null;
const keyOf = (owner) => `${owner.kind}:${owner.id}`;
const baseOf = (owner) => (owner.kind === 'card' ? `/cards/${owner.id}` : `/institutions/${owner.id}`);
const isOwn = (owner, c) => (owner.kind === 'card' ? !c.institution : !!c.institution && c.institution.id === owner.id);
function adapt(c) {
    return {
        id: c.id,
        name: c.name || '', position: c.position || '', phone: c.phone || '', email: c.email || '', note: c.note || '',
        institution: c.institution ? { id: c.institution.id, name: c.institution.name } : null,
        version: c.version || null,
    };
}
const PATCH_FIELDS = { name: 'name', position: 'position', phone: 'phone', email: 'email', note: 'note' };
function load(owner, sig, onLoad) {
    const key = keyOf(owner);
    const hit = store.get(key);
    if (hit && hit.sig === sig)
        return hit;
    const entry = { items: hit ? hit.items : [], loading: true, error: null, sig };
    store.set(key, entry);
    apiGet(`${baseOf(owner)}/contacts`)
        .then((body) => { entry.items = (body.items || []).map(adapt); })
        .catch((e) => { entry.error = e; })
        .finally(() => {
        entry.loading = false;
        if (store.get(key) === entry)
            redraw(key);
        if (onLoad)
            onLoad();
    });
    return entry;
}
export function contactsCount(kind, id) {
    const hit = store.get(`${kind}:${id}`);
    return hit && !hit.loading && !hit.error ? hit.items.length : null;
}
function forgetChains(owner) {
    if (owner.kind !== 'inst')
        return;
    [...store.keys()].forEach((k) => { if (k !== keyOf(owner))
        store.delete(k); });
}
const tel = (p) => String(p || '').replace(/[^\d+]/g, '');
const ICON = {
    phone: '<path d="M3.6 1.8h2.1l1 2.6-1.4.9a7.5 7.5 0 0 0 3.4 3.4l.9-1.4 2.6 1v2.1a1.2 1.2 0 0 1-1.3 1.2A10.4 10.4 0 0 1 2.4 3.1a1.2 1.2 0 0 1 1.2-1.3z"/>',
    mail: '<rect x="1.8" y="3.2" width="10.4" height="7.6" rx="1.3"/><path d="m2.2 4 4.8 3.6L11.8 4"/>',
    edit: '<path d="M9.4 2.3 11.7 4.6 5 11.3l-2.9.6.6-2.9z"/><path d="m8.2 3.5 2.3 2.3"/>',
    del: '<path d="M2.6 4h8.8M5.6 4V2.6h2.8V4M3.8 4l.6 7.4h5.2l.6-7.4"/>',
};
const svg = (name) => `<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor"
  stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;
function rowHTML(c, n, editable, busy, from = false) {
    const chips = [
        c.phone ? `<a class="ct-chip" href="tel:${esc(tel(c.phone))}" title="${esc(t('cards.contacts.call'))}">${svg('phone')}<span>${esc(c.phone)}</span></a>` : '',
        c.email ? `<a class="ct-chip" href="mailto:${esc(c.email)}" title="${esc(t('cards.contacts.write'))}">${svg('mail')}<span>${esc(c.email)}</span></a>` : '',
    ].join('');
    return `<div class="ct-row ${from ? 'from' : 'own'}">
    <span class="party-n" aria-hidden="true">${n}</span>
    <div class="ct-main">
      <div class="ct-name"><b>${esc(c.name || t('cards.contacts.noName'))}</b>${c.position ? `<span>${esc(c.position)}</span>` : ''}</div>
      ${chips ? `<div class="ct-chips">${chips}</div>` : ''}
      ${c.note ? `<div class="ct-note">${esc(c.note)}</div>` : ''}
    </div>
    ${editable ? `<div class="ct-acts">
      <button type="button" class="ct-icon edit" data-ct-edit="${c.id}" ${busy ? 'disabled' : ''}
        title="${esc(t('cards.contacts.edit'))}" aria-label="${esc(t('cards.contacts.editAria'))}">${svg('edit')}</button>
      <button type="button" class="ct-icon del" data-ct-del="${c.id}" ${busy ? 'disabled' : ''}
        title="${esc(t('cards.contacts.delete'))}" aria-label="${esc(t('cards.contacts.deleteAria'))}">${svg('del')}</button>
    </div>` : ''}
  </div>`;
}
function groupsOf(items) {
    const groups = [];
    items.forEach((c) => {
        const last = groups.at(-1);
        if (last && last.inst.id === c.institution.id)
            last.list.push(c);
        else
            groups.push({ inst: c.institution, list: [c] });
    });
    return groups;
}
function chainLineHTML(chain) {
    if (!chain.length)
        return '';
    const groups = groupsOf(chain);
    const text = groups.length === 1
        ? t('cards.contacts.fromInstLine', { n: chain.length, name: groups[0].inst.name })
        : t('cards.contacts.fromInstsLine', { n: chain.length, names: groups.map((g) => `«${g.inst.name}»`).join(', ') });
    return `<div class="ct-chain"><span>${esc(text)}</span>
    <button type="button" class="ct-show" data-ct-chain>${esc(t('cards.contacts.showChain'))}</button></div>`;
}
function listHTML(key, opts) {
    const entry = store.get(key);
    const busy = busyKeys.has(key);
    if (!entry || (entry.loading && !entry.items.length))
        return `<div class="ct-state">${esc(t('cards.contacts.loading'))}</div>`;
    if (entry.error) {
        return `<div class="ct-state ct-err">${esc(t('cards.contacts.loadError'))}
      <button type="button" class="btn btn-ghost btn-sm" data-ct-retry>${esc(t('cards.contacts.retry'))}</button></div>`;
    }
    const own = entry.items.filter((c) => isOwn(opts.owner, c));
    const chain = entry.items.filter((c) => !isOwn(opts.owner, c));
    const rows = own.map((c, i) => rowHTML(c, i + 1, opts.editable, busy)).join('');
    const empty = !own.length && !chain.length && !opts.editable ? `<span class="muted">${esc(t(opts.empty))}</span>` : '';
    return `${rows ? `<div class="party-list">${rows}</div>` : ''}${empty}${chainLineHTML(chain)}
    ${opts.editable ? `<button type="button" class="party-add" data-ct-add ${busy ? 'disabled' : ''}>${esc(t('cards.contacts.add'))}</button>` : ''}`;
}
function sectionHTML(key, opts) {
    const entry = store.get(key);
    const n = entry && !entry.error ? entry.items.filter((c) => isOwn(opts.owner, c)).length : 0;
    return `<div class="sec-h party-sec-h ct-sec-h"><span data-note-anchor>${esc(t(opts.title))}</span>${n ? `<span class="ct-n">${n}</span>` : ''}</div>
    <div class="ct-body">${listHTML(key, opts)}</div>`;
}
function closeCtModal() {
    if (!modal)
        return;
    const m = modal;
    modal = null;
    m.close();
}
function showModal(inner, cls, onMount) {
    closeCtModal();
    const routeOf = () => location.hash.split('?')[0];
    const route = routeOf();
    const onRoute = () => { if (routeOf() !== route)
        closeCtModal(); };
    let back = null;
    const close = openModal(inner, {
        dismiss: () => closeCtModal(),
        onMount(b) {
            back = b;
            b.querySelector('.modal').classList.add('ct-modal', cls);
        },
    });
    window.addEventListener('hashchange', onRoute);
    const m = { back, close: () => { window.removeEventListener('hashchange', onRoute); close(); } };
    modal = m;
    onMount(back, m);
}
const instHref = (inst) => `${INST_HREF}?node=${encodeURIComponent(inst.id)}&tab=contacts`;
function openChain(key, opts) {
    const entry = store.get(key);
    const chain = entry.items.filter((c) => !isOwn(opts.owner, c));
    const groups = groupsOf(chain).map(({ inst, list }) => `<section class="ct-group">
    <div class="ct-group-h"><b title="${esc(inst.name)}">${esc(t('cards.contacts.fromInstNamed', { name: inst.name }))}</b>
      <a class="ct-go" href="${esc(instHref(inst))}" title="${esc(t('cards.contacts.editInInstHint'))}">${esc(t('cards.contacts.editInInst'))}</a></div>
    <div class="party-list">${list.map((c, i) => rowHTML(c, i + 1, false, false, true)).join('')}</div>
  </section>`).join('');
    showModal(`<div class="modal-head">${esc(t('cards.contacts.title'))}<span class="ct-n">${chain.length}</span></div>
    <div class="modal-body ct-chain-body">${groups}</div>
    <div class="modal-foot"><button type="button" class="btn btn-ghost" data-ct-close>${esc(t('cards.contacts.closeBtn'))}</button></div>`, 'ct-chain-modal', (back) => {
        back.querySelector('[data-ct-close]').onclick = closeCtModal;
    });
}
function openEdit(key, opts, id) {
    const entry = store.get(key);
    const c = id === 'new' ? null : entry.items.find((x) => x.id === id);
    if (id !== 'new' && !c)
        return;
    const d = c || {};
    showModal(`<div class="modal-head">${esc(t(c ? 'cards.contacts.editAria' : 'cards.contacts.newTitle'))}</div>
    <div class="modal-body ct-form">
      ${FIELDS.map((f) => `<label class="ct-f ${f.wide ? 'wide' : ''}"><span>${esc(t(f.label))}</span>
        <input class="input" ${f.type ? `type="${f.type}"` : ''} data-ct-f="${f.key}" maxlength="${f.max}"
          value="${esc(f.key === 'phone' ? formatPhone(d.phone) || d.phone || '' : d[f.key] || '')}" autocomplete="off"
          ${PLACEHOLDER[f.key] ? `placeholder="${PLACEHOLDER[f.key]}" ${f.key === 'phone' ? 'inputmode="tel"' : 'inputmode="email"'}` : ''}>
        ${PLACEHOLDER[f.key] ? `<small class="ct-f-err" data-ct-err="${f.key}" hidden>${esc(t(`cards.contacts.${f.key}Invalid`))}</small>` : ''}</label>`).join('')}
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-ct-cancel>${esc(t('cards.cancel'))}</button>
      <button type="button" class="btn btn-primary" data-ct-done>${esc(t('cards.contacts.done'))}</button>
    </div>`, 'ct-edit-modal', (back, m) => {
        const read = () => Object.fromEntries(FIELDS.map((f) => [f.key, back.querySelector(`[data-ct-f="${f.key}"]`).value]));
        const setBusy = (on) => back.querySelectorAll('input,button').forEach((el) => { el.disabled = on; });
        const phone = back.querySelector('[data-ct-f="phone"]');
        const email = back.querySelector('[data-ct-f="email"]');
        const showErr = (k, bad) => {
            back.querySelector(`[data-ct-err="${k}"]`).hidden = !bad;
            back.querySelector(`[data-ct-f="${k}"]`).classList.toggle('is-invalid', bad);
        };
        phone.addEventListener('input', () => {
            const f = formatPhone(phone.value);
            phone.value = f === '+996' ? PREFIX : f;
            showErr('phone', false);
        });
        const PREFIX = '+996 ';
        const toEnd = () => phone.setSelectionRange(phone.value.length, phone.value.length);
        phone.addEventListener('focus', () => { if (!phone.value.trim())
            phone.value = PREFIX; requestAnimationFrame(toEnd); });
        phone.addEventListener('keydown', (e) => {
            if (e.key === 'Backspace' && phone.value === PREFIX && phone.selectionStart === phone.value.length)
                e.preventDefault();
        });
        phone.addEventListener('blur', () => {
            if (phone.value.replace(/\D/g, '') === '996')
                phone.value = '';
            showErr('phone', !phoneValid(phone.value));
        });
        email.addEventListener('input', () => showErr('email', false));
        email.addEventListener('blur', () => showErr('email', !emailValid(email.value)));
        const done = async () => {
            if (phone.value.replace(/\D/g, '') === '996')
                phone.value = '';
            const badPhone = !phoneValid(phone.value);
            const badEmail = !emailValid(email.value);
            showErr('phone', badPhone);
            showErr('email', badEmail);
            if (badPhone || badEmail) {
                (badPhone ? phone : email).focus();
                return;
            }
            email.value = email.value.trim();
            setBusy(true);
            const ok = await commit(key, opts, id, read());
            if (modal !== m)
                return;
            if (ok)
                closeCtModal();
            else
                setBusy(false);
        };
        back.querySelector('[data-ct-cancel]').onclick = closeCtModal;
        back.querySelector('[data-ct-done]').onclick = done;
        back.querySelectorAll('[data-ct-f]').forEach((input) => {
            input.addEventListener('keydown', (e) => { if (e.key === 'Enter') {
                e.preventDefault();
                done();
            } });
        });
        const first = back.querySelector('[data-ct-f="name"]');
        if (first)
            first.focus();
    });
}
function redraw(key) {
    const h = hosts.get(key);
    if (h && h.el.isConnected)
        render(key);
}
function render(key) {
    const { el, opts } = hosts.get(key);
    const noteBtn = el.querySelector('[data-note-target-add]');
    el.innerHTML = sectionHTML(key, opts);
    if (noteBtn)
        (el.querySelector('[data-note-anchor]') || el).append(noteBtn);
    bind(el, key, opts);
}
async function commit(key, opts, id, d) {
    const entry = store.get(key);
    if (isEmpty(d)) {
        if (id === 'new')
            return true;
        return remove(key, opts, id);
    }
    const body = { name: d.name, position: d.position, phone: d.phone, email: d.email, note: d.note };
    const was = id === 'new' ? null : entry.items.find((c) => c.id === id);
    const patch = was && withVersion(was.version, diffOps(was, body, PATCH_FIELDS));
    if (was && !patch)
        return true;
    busyKeys.add(key);
    redraw(key);
    try {
        const row = adapt(id === 'new'
            ? await apiPost(`${baseOf(opts.owner)}/contacts`, body)
            : await apiPatch(`/contacts/${id}`, patch));
        if (id === 'new') {
            const at = entry.items.findIndex((c) => !isOwn(opts.owner, c));
            entry.items.splice(at < 0 ? entry.items.length : at, 0, row);
        }
        else {
            entry.items = entry.items.map((c) => (c.id === row.id ? row : c));
        }
        forgetChains(opts.owner);
        return true;
    }
    catch (e) {
        if (isStaleRecord(e)) {
            staleNotice();
            try {
                entry.items = ((await apiGet(`${baseOf(opts.owner)}/contacts`)).items || []).map(adapt);
            }
            catch (err) {
                entry.error = err;
            }
            return false;
        }
        showFailure(e, { title: t('cards.contacts.saveFailed'), fallback: t('cards.contacts.saveFailed') });
        return false;
    }
    finally {
        busyKeys.delete(key);
        redraw(key);
        if (opts.onLoad)
            opts.onLoad();
    }
}
async function remove(key, opts, id) {
    const entry = store.get(key);
    const c = entry.items.find((x) => x.id === id);
    if (!c)
        return true;
    const ok = await confirmDialog({
        title: t('cards.contacts.deleteTitle'),
        text: t('cards.contacts.deleteText', { name: c.name || c.position || t('cards.contacts.noName') }),
        okLabel: t('cards.contacts.delete'), danger: true,
    });
    if (!ok)
        return false;
    busyKeys.add(key);
    redraw(key);
    try {
        await apiDelete(`/contacts/${id}`);
        entry.items = entry.items.filter((x) => x.id !== id);
        forgetChains(opts.owner);
        toast(t('cards.contacts.deleted'), 'ok');
        return true;
    }
    catch (e) {
        showFailure(e, { title: t('cards.contacts.deleteFailed'), fallback: t('cards.contacts.deleteFailed') });
        return false;
    }
    finally {
        busyKeys.delete(key);
        redraw(key);
        if (opts.onLoad)
            opts.onLoad();
    }
}
function bind(root, key, opts) {
    const retry = root.querySelector('[data-ct-retry]');
    if (retry)
        retry.onclick = () => { store.delete(key); load(opts.owner, opts.sig, opts.onLoad); render(key); };
    const chain = root.querySelector('[data-ct-chain]');
    if (chain)
        chain.onclick = () => openChain(key, opts);
    if (!opts.editable)
        return;
    const add = root.querySelector('[data-ct-add]');
    if (add)
        add.onclick = () => openEdit(key, opts, 'new');
    root.querySelectorAll('[data-ct-edit]').forEach((b) => { b.onclick = () => openEdit(key, opts, +b.dataset.ctEdit); });
    root.querySelectorAll('[data-ct-del]').forEach((b) => { b.onclick = () => remove(key, opts, +b.dataset.ctDel); });
}
function mount(host, opts) {
    const key = keyOf(opts.owner);
    hosts.set(key, { el: host, opts });
    load(opts.owner, opts.sig, opts.onLoad);
    render(key);
}
const cardOwner = (rec) => (rec && /^\d+$/.test(String(rec.id)) ? { kind: 'card', id: +rec.id } : null);
export function cardContactsHTML(rec) {
    return cardOwner(rec) ? `<div class="field ct-cell" data-ct-host data-note-field="contacts" data-note-label="${esc(t('cards.contacts.title'))}"></div>` : '';
}
export function bindCardContacts(scope, rec, editable) {
    const owner = cardOwner(rec);
    const host = owner && scope.$('[data-ct-host]');
    if (!host)
        return;
    mount(host, {
        owner, editable, sig: rec.institutionId || null,
        title: 'cards.contacts.title', empty: 'cards.contacts.emptyOc',
    });
}
export function institutionContactsHTML() {
    return '<div class="ict-panel" data-ct-host></div>';
}
export function bindInstitutionContacts(scope, id, editable, onLoad) {
    const host = scope.$('[data-ct-host]');
    if (!host)
        return;
    mount(host, {
        owner: { kind: 'inst', id }, editable, sig: null, onLoad,
        title: 'cards.contacts.ownInst', empty: 'cards.contacts.emptyInst',
    });
}
