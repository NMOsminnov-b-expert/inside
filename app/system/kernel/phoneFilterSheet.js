import { esc, isPhone } from './dom.js';
import { motionCalm } from './motion.js';
import { openLayer } from './layers.js';
import { phoneIcon, phoneTile } from './phoneIcons.js';
import { pageText } from '../localization/index.js';
const SLIDE = { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)' };
const AWAY = { duration: 240, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' };
let live = null;
let step = null;
let settle = null;
export const phonePanel = (el) => (isPhone() && el?.closest?.('.mshell .reg-facets-wrap .reg-facets')) || null;
const wrapOf = (panel) => panel.closest('.reg-facets-wrap');
const shown = (wrap) => !wrap.classList.contains('closed') && !wrap.classList.contains('is-leaving') && !wrap.hidden;
const headOf = (section) => section.querySelector(':scope > .reg-facet-h');
const keyOf = (section) => {
    const b = headOf(section);
    if (!b)
        return '';
    return b.dataset.ft || [...b.attributes].find((a) => a.name.startsWith('data-'))?.value || '';
};
const chosen = (section) => !!section.querySelector('.reg-facet-h .pill-mini, .reg-facet-h .reg-facet-val.on');
const isDefault = (input) => input.value === '' || Object.values(input.dataset).includes('any');
export const facetChosen = (section) => chosen(section) || !!section.querySelector('input[type=checkbox]:checked');
const mark = (input) => [input.value, ...Object.values(input.dataset)].join('|');
export function phoneSelectHTML({ label, attr, options, disabled = false, tile = '', set = false }) {
    const on = options.find((o) => o.on) || options[0];
    return `<label class="fs-s${set ? ' on' : ''}">${tile}<span>${esc(label)}</span><b>${esc(on?.label || '')}</b><i>${phoneIcon('updown', 2.2)}</i>
    <select class="fs-sel" data-psel-skip ${attr} aria-label="${esc(label)}"${disabled ? ' disabled' : ''}>${options.map((o) => `<option value="${esc(o.value)}"${o === on ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
}
export const phoneSortHTML = (rows) => `<section class="fs-sort">${rows.map((row, i) => phoneSelectHTML({ ...row, tile: phoneTile('slate', i ? 'order' : 'sort') })).join('')}</section>`;
export function setPhoneSelect(select, value) {
    if (!select)
        return;
    select.value = value;
    relabel({ target: select });
}
function relabel(e) {
    if (!e.target.matches?.('.fs-sel'))
        return;
    const value = e.target.closest('.fs-s')?.querySelector('b');
    if (value)
        value.textContent = e.target.selectedOptions[0]?.text || '';
}
function openFacet(e) {
    const button = e.target.closest?.('.reg-facet-h:not([data-ft])');
    const section = button?.closest('.reg-facet');
    const body = section?.querySelector(':scope > .reg-facet-body');
    if (!body || !section.closest('.ft-zone'))
        return;
    e.stopPropagation();
    e.preventDefault();
    const s = openStep(section, body, { title: titleOf(button), close: () => s.leave(), reset: () => clearFacet() });
}
function refreshRow(e) {
    const s = step;
    if (!s || s.own || e.target.type !== 'checkbox')
        return;
    setTimeout(() => {
        if (step !== s || !s.body.isConnected)
            return;
        const labels = [...s.body.querySelectorAll('input:checked')].map((i) => i.closest('label')?.querySelector('.reg-facet-l')?.textContent.trim()).filter(Boolean);
        const value = headOf(s.section).querySelector('.reg-facet-val');
        if (value) {
            value.textContent = labels.join(', ') || pageText('pages.all');
            value.classList.toggle('on', !!labels.length);
        }
        s.nav.querySelector('[data-fs-reset]').disabled = !labels.length;
    });
}
const titleOf = (button) => [...button.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
function clearFacet() {
    if (!step)
        return;
    const inputs = () => (step ? [...step.body.querySelectorAll('input:is([type=checkbox],[type=radio])')] : []);
    const radio = inputs().find((i) => i.type === 'radio' && isDefault(i));
    if (radio) {
        radio.click();
        return;
    }
    for (const key of inputs().filter((i) => i.checked).map(mark))
        inputs().find((i) => i.checked && mark(i) === key)?.click();
}
export function focusFilters() {
    const active = document.activeElement;
    if (!active || active === document.body || active.closest('.reg-facets-wrap'))
        document.querySelector('[data-shell-filters]')?.focus({ preventScroll: true });
}
const watched = new WeakSet();
function watch(wrap, panel) {
    if (watched.has(wrap) || typeof MutationObserver !== 'function')
        return;
    watched.add(wrap);
    new MutationObserver(() => {
        if (shown(wrap)) {
            if (live?.panel !== panel)
                live = { id: panel.dataset.fs, panel, top: 0 };
            return;
        }
        if (live?.panel === panel) {
            live = null;
            focusFilters();
        }
        if (!wrap.classList.contains('closed') && !wrap.hidden) {
            if (step?.panel === panel)
                step.release({ restore: false });
            return;
        }
        if (wrap.classList.contains('fs-still'))
            wrap.classList.remove('fs-still');
        if (step?.panel === panel) {
            step.instant = true;
            step.close();
        }
    }).observe(wrap, { attributes: true, attributeFilter: ['class', 'hidden'] });
    panel.addEventListener('scroll', () => { if (live?.panel === panel)
        live.top = panel.scrollTop; }, { passive: true });
}
export function dressPhoneFilters(rail, id, count = 0) {
    const panel = phonePanel(rail);
    if (!panel)
        return;
    const wrap = wrapOf(panel);
    if (panel.dataset.fs !== id) {
        panel.dataset.fs = id;
        if (!panel.classList.contains('fs')) {
            panel.classList.add('fs');
            panel.addEventListener('click', openFacet, true);
            panel.addEventListener('change', relabel, true);
            panel.addEventListener('change', refreshRow);
        }
    }
    watch(wrap, panel);
    for (const button of panel.querySelectorAll('.ft-zone .reg-facet-h:not([data-ft])')) {
        button.setAttribute('aria-haspopup', 'dialog');
        button.removeAttribute('aria-expanded');
        if (button.querySelector('.reg-facet-val'))
            continue;
        const section = button.closest('.reg-facet');
        const labels = [...section.querySelectorAll('.reg-facet-body input:checked')].filter((i) => i.value !== '')
            .map((i) => i.closest('label')?.querySelector('.reg-facet-l')?.textContent.trim()).filter(Boolean);
        button.insertAdjacentHTML('beforeend', `<span class="reg-facet-val${chosen(section) ? ' on' : ''}">${labels.length ? esc(labels.join(', ')) : pageText('pages.all')}</span>`);
    }
    const toggle = document.querySelector(`.mshell [data-m-filters][aria-controls="${wrap.id || '-'}"]`)
        || (wrap.previousElementSibling?.matches('[data-m-filters]') ? wrap.previousElementSibling : null);
    if (toggle)
        toggle.dataset.mFilters = String(count || '');
    const reset = panel.querySelector(':scope > .reg-mobile-filter-head [data-reset-filters]');
    if (reset)
        reset.disabled = !count;
    if (!shown(wrap)) {
        if (live?.id === id && live.panel !== panel) {
            live = null;
            focusFilters();
        }
        if (step?.id === id) {
            step.instant = true;
            step.close();
        }
        return;
    }
    if (live?.id === id) {
        if (live.panel !== panel)
            wrap.classList.add('fs-still');
        panel.scrollTop = live.top;
    }
    live = { id, panel, top: panel.scrollTop };
    if (step?.id === id && !step.body.isConnected)
        remount(panel);
}
function remount(panel) {
    const s = step;
    const section = [...panel.querySelectorAll('.ft-zone .reg-facet')].find((el) => keyOf(el) === s.key);
    const body = section?.querySelector(':scope > .reg-facet-body');
    if (!body || s.own) {
        s.instant = true;
        s.close();
        return;
    }
    const top = s.top;
    Object.assign(s, { panel, section, body });
    panel.scrollTop = s.panelTop;
    mount(s);
    panel.style.height = s.height;
    body.scrollTop = top;
}
function mount(s) {
    const { panel, section, body } = s;
    const nav = document.createElement('header');
    nav.className = 'fs-nav';
    nav.innerHTML = `<button type="button" class="fs-circ" data-fs-back aria-label="${pageText('cards.back')}">${phoneIcon('back', 2.4)}</button><h2>${esc(s.title)}</h2>
    <button type="button" class="fs-reset" data-fs-reset>${pageText('cards.phone.reset')}</button>`;
    const clear = nav.lastElementChild;
    clear.disabled = s.own ? !s.reset : !chosen(section);
    clear.onclick = (e) => { e.stopPropagation(); s.reset?.(); };
    nav.firstElementChild.onclick = (e) => { e.stopPropagation(); s.close(); };
    s.nav = nav;
    s.panelTop = panel.scrollTop;
    body.prepend(nav);
    body.inert = false;
    body.classList.add('fs-step');
    body.style.setProperty('--fs-top', `${s.panelTop}px`);
    section.classList.add('fs-on');
    const single = !!body.querySelector('input[type=radio]');
    panel.classList.add('fs-stepping');
    panel.classList.toggle('fs-foot', !s.own && !single);
    const foot = panel.querySelector(':scope > .filter-apply');
    body.style.setProperty('--fs-foot', `${!s.own && !single && foot ? foot.offsetHeight : 0}px`);
    body.onscroll = () => { s.top = body.scrollTop; };
}
function unmount(s) {
    s.nav?.remove();
    s.body.classList.remove('fs-step');
    s.body.getAnimations?.().forEach((a) => a.cancel());
    s.section.classList.remove('fs-on');
    if (step?.panel === s.panel)
        return;
    s.panel.classList.remove('fs-stepping', 'fs-foot');
    s.panel.style.height = '';
}
function fit(s, growOnly) {
    const { panel, body } = s;
    body.style.height = 'auto';
    const need = body.offsetHeight;
    body.style.height = '';
    const now = parseFloat(panel.style.height) || panel.offsetHeight;
    const cap = Math.min(window.innerHeight * 0.92, 760);
    const next = Math.min(Math.max(need, 300), cap);
    if (growOnly && next <= now)
        return;
    panel.style.height = s.height = `${next}px`;
}
export function openStep(section, body, { title, close, reset = null, own = false }) {
    settle?.();
    if (step) {
        step.instant = true;
        step.close();
    }
    const panel = phonePanel(section);
    const s = step = { id: panel.dataset.fs, key: keyOf(section), panel, section, body, title, close, reset, own, top: 0 };
    const height = panel.offsetHeight;
    mount(s);
    panel.style.height = `${height}px`;
    void panel.offsetHeight;
    fit(s);
    if (!motionCalm())
        body.animate?.([{ transform: 'translateX(100%)' }, { transform: 'none' }], SLIDE);
    s.release = openLayer({
        root: () => (step === s ? s.body : null), modal: true, history: true, kind: 'sheet',
        initial: s.nav.firstElementChild, source: headOf(section), close: () => s.close(),
    });
    s.fit = (growOnly) => { if (step === s)
        fit(s, growOnly); };
    s.leave = (done) => {
        if (step !== s)
            return;
        step = null;
        s.release({ restore: false });
        const end = () => {
            if (settle === end)
                settle = null;
            clearTimeout(timer);
            unmount(s);
            done?.();
        };
        let timer;
        if (s.instant || motionCalm() || !s.body.isConnected || !s.body.animate) {
            end();
            return;
        }
        settle = end;
        const from = panel.offsetHeight;
        s.panel.style.height = '';
        const to = s.panel.offsetHeight;
        s.panel.style.height = `${from}px`;
        void s.panel.offsetHeight;
        s.panel.style.height = `${to}px`;
        s.body.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], AWAY);
        headOf(s.section)?.focus({ preventScroll: true });
        timer = setTimeout(end, AWAY.duration);
    };
    return s;
}
