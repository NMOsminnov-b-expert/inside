import { esc } from '../../kernel/dom.js';
import { apiGet, apiPost, apiPostForm } from '../../kernel/api.js';
import { getFormatLocale } from '../../localization/index.js';
import { tx } from './inventory.js';
const PREVIEW_ROWS = 8;
const checks = new Map();
const num = (v) => Number(v || 0).toLocaleString(getFormatLocale());
export function importSectionHTML(nodeId) {
    if (!nodeId)
        return '';
    const c = checks.get(nodeId);
    const r = c && c.result;
    const stat = (k, tone, hint) => `<li class="inv-chk inv-chk-${tone}"><b>${num(r[k])}</b><span>${esc(tx(`imp.${k}`))}</span>${hint ? `<span class="muted">${esc(hint)}</span>` : ''}</li>`;
    const preview = r && (r.preview || []).length ? `<div class="inv-prev-scroll"><table class="itbl dtbl-grid"><thead><tr><th>${esc(tx('col.inst'))}</th><th>${esc(tx('col.name'))}</th><th>${esc(tx('col.invNo'))}</th><th>${esc(tx('col.code'))}</th><th class="num">${esc(tx('col.qty'))}</th></tr></thead><tbody>
    ${r.preview.slice(0, PREVIEW_ROWS).map((p) => `<tr><td class="ell">${esc(p.institution_name || p.institution || '—')}</td><td class="ell">${esc(p.name || '')}</td><td>${esc(p.inv_no || '—')}</td><td>${esc(p.account_code || '—')}</td><td class="num">${esc(p.qty ?? '')}</td></tr>`).join('')}</tbody></table></div>` : '';
    const body = !c ? `<button type="button" class="cod-drop" data-inv-imp-pick>${esc(tx('imp.pick'))}</button><div class="ihint">${esc(tx('imp.hint'))}</div>`
        : c.busy ? `<div class="ihint">${esc(tx('imp.busy', { name: c.file }))}</div>`
            : c.error ? `<div class="inotice">${esc(c.error)}</div><button type="button" class="btn btn-ghost btn-sm" data-inv-imp-pick>${esc(tx('imp.again'))}</button>`
                : `<div class="ihint"><b>${esc(c.file)}</b></div><ul class="inv-chks">${stat('rows_ok', 'green', tx('imp.rows_ok.hint'))}${stat('rows_no_inst', 'amber', tx('imp.rows_no_inst.hint'))}${stat('dup_inv', 'rose')}${stat('no_code', 'slate', tx('imp.no_code.hint'))}</ul>${preview}
          <div class="inv-imp-acts"><button type="button" class="btn btn-ghost btn-sm" data-inv-imp-cancel>${esc(tx('imp.cancel'))}</button><button type="button" class="btn btn-primary btn-sm" data-inv-imp-save ${r.rows_ok ? '' : 'disabled'}>${esc(tx('imp.save', { n: num(r.rows_ok) }))}</button></div>`;
    return `<div class="inv-imp" data-inv-imp>${body}<button type="button" class="btn btn-ghost btn-sm inv-tpl" data-inv-tpl>${esc(tx('imp.template'))}</button><input type="file" hidden accept=".xlsx" data-inv-imp-file></div>`;
}
export function bindImport(root, ctx) {
    const box = root.querySelector('[data-inv-imp]');
    if (!box)
        return;
    const id = ctx.nodeId;
    const file = box.querySelector('[data-inv-imp-file]');
    box.querySelectorAll('[data-inv-imp-pick]').forEach((b) => { b.onclick = () => file.click(); });
    file.onchange = async () => {
        const f = file.files[0];
        if (!f)
            return;
        if (!/\.xlsx$/i.test(f.name)) {
            ctx.toast(tx('imp.onlyXlsx'), 'warn');
            return;
        }
        const c = { file: f.name, busy: true };
        checks.set(id, c);
        ctx.repaint();
        try {
            const form = new FormData();
            form.append('file', f, f.name);
            c.result = await apiPostForm(`/cod/nodes/${id}/inventory/import`, form);
        }
        catch (err) {
            c.error = (err && err.message) || tx('fail');
        }
        c.busy = false;
        ctx.repaint();
    };
    const cancel = box.querySelector('[data-inv-imp-cancel]');
    if (cancel)
        cancel.onclick = () => { checks.delete(id); ctx.repaint(); };
    const save = box.querySelector('[data-inv-imp-save]');
    if (save)
        save.onclick = async () => {
            const c = checks.get(id);
            save.disabled = true;
            try {
                await apiPost(`/cod/nodes/${id}/inventory/import/${encodeURIComponent(c.result.token)}`, {});
                ctx.toast(tx('imp.saved', { n: num(c.result.rows_ok) }), 'ok');
                checks.delete(id);
                ctx.afterAllocate();
            }
            catch (err) {
                save.disabled = false;
                ctx.fail(tx('imp.saveFail'))(err);
            }
        };
    box.querySelector('[data-inv-tpl]').onclick = async () => {
        try {
            const res = await apiGet('/cod/inventory/template', { raw: true });
            const blob = await res.blob();
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = tx('imp.templateName');
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }
        catch (err) {
            ctx.fail(tx('imp.templateFail'))(err);
        }
    };
}
