import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { closeModal } from './motion.js';
import { modalLayer, releaseModal } from './layers.js';
import { bindSheetDrag } from './sheetDrag.js';
import { holdSheetHistory } from '../shell/sheetHistory.js';
export function openModal(inner, { onMount, dismiss, canClose = () => true, history: own = false, drag = false } = {}) {
    const source = document.activeElement;
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${inner}</div>`;
    document.body.appendChild(back);
    let release = null;
    const close = (after) => {
        const r = release;
        release = null;
        if (typeof after === 'function') {
            if (r && history.state?.insideSheet) {
                const done = () => {
                    clearTimeout(timer);
                    window.removeEventListener('popstate', done);
                    setTimeout(after, 0);
                };
                const timer = setTimeout(done, 400);
                window.addEventListener('popstate', done, { once: true });
            }
            else
                setTimeout(after, 0);
        }
        r?.();
        closeModal(back);
    };
    if (own)
        release = holdSheetHistory(() => { if (back.isConnected) {
            release = null;
            dismiss(() => closeModal(back));
        } });
    if (onMount)
        onMount(back, close);
    modalLayer(back, () => dismiss(close), { canClose, source });
    if (drag && typeof window.matchMedia === 'function' && window.matchMedia('(max-width:767px)').matches) {
        bindSheetDrag({ sheet: back.querySelector('.modal'), back, head: '.pms-grab, .pms-head, .pp-where-head, .pflow-head',
            onDismiss: () => { releaseModal(back); dismiss(close); }, onGone: () => back.remove() });
    }
    const away = () => { if (back.isConnected)
        dismiss(close); };
    window.addEventListener('hashchange', away, { once: true });
    return close;
}
export function confirmDialog({ title = translate('cards.confirmation'), text = '', okLabel = translate('cards.confirm'), danger = false, okClass = '' }) {
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(title)}</div>
       <div class="modal-body">${esc(text)}</div>
       <div class="modal-foot">
         <button class="btn btn-ghost" data-modal-cancel>${translate('cards.cancel')}</button>
         <button class="btn ${danger ? 'btn-danger' : 'btn-ok'} ${okClass}" data-modal-ok>${esc(okLabel)}</button>
       </div>`, {
            dismiss: (close) => { close(); resolve(false); },
            onMount(back, close) {
                const done = (v) => { close(); resolve(v); };
                back.querySelector('[data-modal-ok]').onclick = () => done(true);
                back.querySelector('[data-modal-cancel]').onclick = () => done(false);
                back.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.target.closest('button'))
                    done(true); });
                back.querySelector(danger ? '[data-modal-cancel]' : '[data-modal-ok]').focus();
            },
        });
    });
}
export function choiceDialog({ title = translate('cards.confirmation'), text = '', choices = [], stayLabel = translate('cards.cancel') }) {
    return new Promise((resolve) => {
        const buttons = choices.map((c) => `<button class="btn ${c.primary ? 'btn-ok' : c.danger ? 'btn-ghost choice-danger' : 'btn-ghost'}" data-modal-choice="${esc(c.key)}">${esc(c.label)}</button>`).join('');
        openModal(`<div class="modal-head">${esc(title)}</div>
       ${text ? `<div class="modal-body">${esc(text)}</div>` : ''}
       <div class="modal-foot">
         <button class="btn btn-ghost" data-modal-cancel>${esc(stayLabel)}</button>
         ${buttons}
       </div>`, {
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                const done = (v) => { close(); resolve(v); };
                back.querySelectorAll('[data-modal-choice]').forEach((b) => { b.onclick = () => done(b.dataset.modalChoice); });
                back.querySelector('[data-modal-cancel]').onclick = () => done(null);
                (back.querySelector('.btn-ok[data-modal-choice]') || back.querySelector('[data-modal-cancel]')).focus();
            },
        });
    });
}
export function noticeDialog({ title = translate('cards.message'), text = '', items = [], okLabel = translate('cards.understood'), report = null }) {
    const list = items.length
        ? `<ul class="notice-list">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`
        : '';
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(title)}</div>
       <div class="modal-body">${text ? `<p class="notice-text">${esc(text)}</p>` : ''}${list}</div>
       <div class="modal-foot">
         ${report ? `<button class="btn btn-ghost" data-modal-report>${esc(translate('bug.report'))}</button>` : ''}
         <button class="btn btn-primary" data-modal-ok>${esc(okLabel)}</button>
       </div>`, {
            dismiss: (close) => { close(); resolve(); },
            onMount(back, close) {
                const done = () => { close(); resolve(); };
                const reportBtn = back.querySelector('[data-modal-report]');
                if (reportBtn)
                    reportBtn.onclick = () => { done(); report(); };
                back.querySelector('[data-modal-ok]').onclick = done;
                back.addEventListener('keydown', (e) => { if (e.key === 'Enter')
                    done(); });
                back.querySelector('[data-modal-ok]').focus();
            },
        });
    });
}
export function promptDialog({ title = translate('cards.input'), label = '', value = '', placeholder = '', okLabel = translate('cards.save'), maxlength = 0 }) {
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(title)}</div>
       <div class="modal-body">
         <div class="field">
           ${label ? `<label>${esc(label)}</label>` : ''}
           <input class="input" data-modal-input ${maxlength ? `maxlength="${maxlength}"` : ''}
             value="${esc(value)}" placeholder="${esc(placeholder)}">
           ${maxlength ? '<div class="field-left muted" data-modal-left></div>' : ''}
         </div>
       </div>
       <div class="modal-foot">
         <button class="btn btn-ghost" data-modal-cancel>${translate('cards.cancel')}</button>
         <button class="btn btn-ok" data-modal-ok>${esc(okLabel)}</button>
       </div>`, {
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                const input = back.querySelector('[data-modal-input]');
                const done = (v) => { close(); resolve(v); };
                const left = back.querySelector('[data-modal-left]');
                if (left) {
                    const tick = () => {
                        const rest = maxlength - input.value.length;
                        left.textContent = rest > Math.min(200, Math.round(maxlength / 4)) ? '' : translate('cards.remainingCharacters', { value1: rest });
                    };
                    input.addEventListener('input', tick);
                    tick();
                }
                back.querySelector('[data-modal-ok]').onclick = () => done(input.value);
                back.querySelector('[data-modal-cancel]').onclick = () => done(null);
                input.addEventListener('keydown', (e) => { if (e.key === 'Enter')
                    done(input.value); });
                input.focus();
                input.select();
            },
        });
    });
}
export function selectDialog({ title = translate('cards.selection'), options = [], value = '' }) {
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(title)}</div>
       <div class="modal-body">
         <div class="modal-list">
           ${options.map((o) => `<button class="modal-opt ${o === value ? 'active' : ''}" data-modal-opt="${esc(o)}">${esc(o)}</button>`).join('')}
         </div>
       </div>
       <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>${translate('cards.cancel')}</button></div>`, {
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                back.querySelectorAll('[data-modal-opt]').forEach((b) => {
                    b.onclick = () => { close(); resolve(b.dataset.modalOpt); };
                });
                back.querySelector('[data-modal-cancel]').onclick = () => { close(); resolve(null); };
                back.querySelector('.modal-opt.active')?.focus();
            },
        });
    });
}
export function formDialog({ title = translate('cards.creation'), fields = [], okLabel = translate('cards.create'), onSubmit }) {
    let submitting = false;
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(title)}</div>
       <div class="modal-body">
         <div class="grid g-1" style="display:flex;flex-direction:column;gap:10px">
           ${fields.map((f) => f.checkbox
            ? `<label style="display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer">
                  <input type="checkbox" data-modal-field="${esc(f.key)}" ${f.required ? 'required' : ''}>
                  <span>${esc(f.label)}${f.required ? '<span class="req">*</span>' : ''}</span>
                </label>`
            : `<div class="field">
             <label>${esc(f.label)}${f.required ? '<span class="req">*</span>' : ''}</label>
             ${f.hint ? `<small class="muted">${esc(f.hint)}</small>` : ''}
             ${f.tree
                ? f.tree.html(f.key, f.value)
                : f.options
                    ? `<select class="select" data-modal-field="${esc(f.key)}">
                    <option value="">${esc(f.placeholder || translate('cards.notSelected'))}</option>
                    ${f.options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(f.value || '') ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
                  </select>`
                    : `<input class="input" data-modal-field="${esc(f.key)}" ${f.maxlength ? `maxlength="${f.maxlength}"` : ''}
                    value="${esc(f.value || '')}" placeholder="${esc(f.placeholder || '')}">`}
           </div>`).join('')}
         </div>
         <div class="modal-err" data-modal-err hidden>${translate('cards.required')}</div>
       </div>
       <div class="modal-foot">
         <button class="btn btn-ghost" data-modal-cancel>${translate('cards.cancel')}</button>
         <button class="btn btn-ok" data-modal-ok>${esc(okLabel)}</button>
       </div>`, {
            dismiss: (close) => { close(); resolve(null); },
            canClose: () => !submitting,
            onMount(back, close) {
                const trees = fields.filter((f) => f.tree);
                const read = () => {
                    const values = {};
                    back.querySelectorAll('[data-modal-field]').forEach((i) => {
                        values[i.dataset.modalField] = i.type === 'checkbox' ? i.checked : i.value.trim();
                    });
                    trees.forEach((f) => { values[f.key] = f.tree.value(f.key); });
                    return values;
                };
                const scope = {
                    $: (sel) => back.querySelector(sel),
                    $$: (sel) => [...back.querySelectorAll(sel)],
                };
                const redrawTrees = () => {
                    trees.forEach((f) => {
                        const box = back.querySelector(`[data-ipick="${f.key}"]`);
                        if (!box)
                            return;
                        box.outerHTML = f.tree.html(f.key, undefined);
                    });
                    bindTrees();
                };
                const bindTrees = () => trees.forEach((f) => f.tree.bind(scope, f.key, null, redrawTrees));
                bindTrees();
                fields.filter((f) => f.bind).forEach((f) => f.bind(back.querySelector(`[data-modal-field="${f.key}"]`)));
                const submit = async () => {
                    if (submitting)
                        return;
                    const error = back.querySelector('[data-modal-err]');
                    error.hidden = true;
                    const values = read();
                    const missing = fields.filter((f) => f.required && !values[f.key]);
                    if (missing.length) {
                        if (missing[0].checkbox)
                            back.querySelector(`[data-modal-field="${missing[0].key}"]`)?.focus();
                        error.textContent = translate('cards.required');
                        error.hidden = false;
                        return;
                    }
                    const buttons = back.querySelectorAll('.modal-foot button');
                    submitting = true;
                    buttons.forEach((button) => { button.disabled = true; });
                    try {
                        if (onSubmit)
                            await onSubmit(values);
                        close();
                        resolve(values);
                    }
                    catch (err) {
                        error.textContent = err.message || translate('cards.saveFailed');
                        error.hidden = false;
                        const bad = err.field && back.querySelector(`[data-modal-field="${err.field}"]`);
                        if (bad) {
                            bad.setAttribute('aria-invalid', 'true');
                            bad.focus();
                            bad.addEventListener('input', () => bad.removeAttribute('aria-invalid'), { once: true });
                        }
                    }
                    finally {
                        submitting = false;
                        buttons.forEach((button) => { button.disabled = false; });
                    }
                };
                back.querySelector('[data-modal-ok]').onclick = submit;
                back.querySelector('[data-modal-cancel]').onclick = () => { if (!submitting) {
                    close();
                    resolve(null);
                } };
                back.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        submit();
                    }
                });
                const first = back.querySelector('[data-modal-field]');
                if (first)
                    first.focus();
            },
        });
    });
}
export function actionSheet({ title = '', actions = [], selectedKey = null, history = false }) {
    return new Promise((resolve) => {
        const rows = actions.map((a) => (a.divider
            ? '<div class="sheet-divider" role="separator"></div>'
            : `<button class="sheet-act${a.danger ? ' danger' : ''}" data-sheet-act="${esc(a.key)}" ${selectedKey != null && String(a.key) === String(selectedKey) ? 'aria-current="true"' : ''} ${a.disabled ? 'disabled' : ''}>
          ${a.iconHTML ? `<span class="sheet-act-ico" aria-hidden="true">${a.iconHTML}</span>` : ''}<span class="sheet-act-label">${esc(a.label)}</span>
          ${a.hint ? `<span class="sheet-act-hint">${esc(a.hint)}</span>` : ''}
        </button>`)).join('');
        openModal(`${title ? `<div class="modal-head">${esc(title)}</div>` : ''}
       <div class="modal-body sheet-acts">${rows}</div>
       <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>${translate('cards.cancel')}</button></div>`, {
            history,
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                back.querySelector('.modal').classList.add('modal-sheet');
                back.querySelectorAll('[data-sheet-act]').forEach((b) => {
                    b.onclick = () => { close(); resolve(b.dataset.sheetAct); };
                });
                back.querySelector('[data-modal-cancel]').onclick = () => { close(); resolve(null); };
                (back.querySelector('[data-sheet-act][aria-current]:not([disabled])') || back.querySelector('[data-sheet-act]:not([disabled])'))?.focus();
            },
        });
    });
}
