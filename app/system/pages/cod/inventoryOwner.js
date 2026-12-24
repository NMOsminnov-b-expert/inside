import { esc } from '../../kernel/dom.js';
import { apiGet, apiPost } from '../../kernel/api.js';
import { openModal } from '../../kernel/dialog.js';
import { t as translate, getFormatLocale } from '../../localization/index.js';
const tx = (k, p) => translate(`pages.cod.inv.${k}`, p);
const fmt = (v, d = 0) => Number(v || 0).toLocaleString(getFormatLocale(), { maximumFractionDigits: d });
const cache = new Map();
function load(url, repaint, fallback) {
    let s = cache.get(url);
    if (s)
        return s;
    s = { data: null, error: null, stub: false };
    cache.set(url, s);
    apiGet(url).then((d) => { s.data = d || {}; })
        .catch((e) => { if (e && e.status === 404 && fallback) {
        s.stub = true;
        s.data = fallback();
    }
    else
        s.error = e; })
        .finally(() => repaint());
    return s;
}
export const invalidateOwner = () => cache.clear();
function unresolvedFiles(ctx) {
    return load(`/cod/nodes/${ctx.nodeId}/inventory/unresolved-files`, ctx.repaint, () => ({ items: [] }));
}
export const unresolvedCount = (own, tree) => own?.data?.unresolved ?? tree?.data?.unresolved ?? (own?.data?.totals || []).reduce((a, t) => a + (+t.rows || 0), 0);
export function unresolvedHTML(ctx) {
    if (!ctx.state.unresOpen)
        return '';
    const f = unresolvedFiles(ctx);
    const items = Array.isArray(f.data) ? f.data : f.data?.items || [];
    const body = !f.data && !f.error ? `<p class="st-sub">${esc(tx('unres.loading'))}</p>`
        : f.error ? `<div class="inotice">${esc(tx('unres.fail'))}</div>`
            : !items.length ? `<p class="st-sub">${esc(tx(f.stub ? 'unres.stub' : 'unres.noFiles'))}</p>`
                : `<ul class="inv-unres-files">${items.map((x, i) => `<li><div class="inv-unres-f"><b class="ell" title="${esc(x.file)}">${esc(x.file)}</b><span class="muted">${esc(tx('unres.fileStat', { rows: fmt(x.rows), cost: fmt(x.cost, 2) }))}</span></div>
          <div class="inv-unres-acts"><button type="button" class="btn btn-primary btn-sm" data-inv-file-pick="${i}" ${ctx.readOnly ? 'disabled' : ''}>${esc(tx('unres.pick'))}</button>${(x.suggest || []).slice(0, 3).map((g) => `<button type="button" class="btn btn-ghost btn-sm" data-inv-file-to="${i}|${g.cod_node_id}" ${ctx.readOnly ? 'disabled' : ''} title="${esc(tx('unres.score', { n: Math.round((+g.score || 0) * 100) }))}">${esc(tx('unres.maybe', { name: g.institution_name }))}</button>`).join('')}</div></li>`).join('')}</ul>`;
    return `<section class="st-card s12 inv-unres-card" data-inv-unres><h3>${esc(tx('unres.files'))}</h3><p class="st-sub">${esc(tx('unres.hint'))}</p>${body}</section>`;
}
export function pickSub(ctx, title) {
    const subs = ctx.subs || [];
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(title)}</div>
      <div class="modal-body"><label class="ifield"><span>${esc(tx('docs.pick'))}</span>
        <select class="select" data-inv-sub>${subs.map((k) => `<option value="${k.nodeId}">${esc(k.name)}</option>`).join('')}</select></label>
        <div class="ihint">${esc(tx('unres.hint'))}</div></div>
      <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>${esc(translate('cards.cancel'))}</button><button class="btn btn-ok" data-modal-ok ${subs.length ? '' : 'disabled'}>${esc(tx('docs.move'))}</button></div>`, {
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                back.querySelector('[data-modal-cancel]').onclick = () => { close(); resolve(null); };
                back.querySelector('[data-modal-ok]').onclick = () => { const v = +back.querySelector('[data-inv-sub]').value; close(); resolve(v || null); };
            },
        });
    });
}
export async function moveOwner(ctx, body) {
    try {
        await apiPost(`/cod/nodes/${ctx.nodeId}/inventory/owner`, body);
        ctx.toast(tx('unres.moved'), 'ok');
        return true;
    }
    catch (err) {
        ctx.fail(tx('docs.fail'))(err);
        return false;
    }
}
export function bindUnresolved(root, ctx, done) {
    const box = root.querySelector('[data-inv-unres]');
    if (!box)
        return;
    const fd = unresolvedFiles(ctx).data;
    const files = Array.isArray(fd) ? fd : fd?.items || [];
    const run = async (i, node) => { const f = files[+i]; if (f && node && await moveOwner(ctx, { file: f.file, cod_node_id: node }))
        done(); };
    box.querySelectorAll('[data-inv-file-to]').forEach((b) => { b.onclick = () => { const [i, node] = b.dataset.invFileTo.split('|'); run(i, +node); }; });
    box.querySelectorAll('[data-inv-file-pick]').forEach((b) => {
        b.onclick = async () => { const f = files[+b.dataset.invFilePick]; run(b.dataset.invFilePick, await pickSub(ctx, tx('unres.fileTitle', { name: f?.file || '' }))); };
    });
}
