import { __css } from '../../env.js';
import { esc } from '../../kernel/dom.js';
import { loadLayout, saveLayout } from '../../kernel/layoutMemory.js';
import { fold, snapFold } from '../../kernel/motion.js';
await __css(new URL('./sectionCard.css', import.meta.url).href);
export function sections(memoryKey) {
    const shut = (key) => !!loadLayout(memoryKey, {})[key];
    function section(key, idx, tone, title, summary, body, { tools = '', attrs = '', cls = '', bodyCls = '', note = false } = {}) {
        const closed = shut(key);
        const num = String(idx).padStart(2, '0');
        return `<section class="card t-${tone} sec-card${cls ? ` ${cls}` : ''}${closed ? ' collapsed' : ''}" data-sec="${esc(key)}" ${attrs}>
    <div class="card-head" role="button" tabindex="0" aria-expanded="${!closed}" data-sec-tgl="${esc(key)}"><span class="card-idx">${num}</span><h3>${esc(title)}</h3>${summary ? `<span class="hint" title="${esc(summary)}">${esc(summary)}</span>` : ''}${note ? '<span class="sec-tools sec-note-tools" data-note-anchor></span>' : ''}${tools ? `<div class="sec-tools">${tools}</div>` : ''}<span class="chev" aria-hidden="true">▾</span></div>
    <div class="card-body-wrap"><div class="card-pad sec-body${bodyCls ? ` ${bodyCls}` : ''}">${body}</div></div></section>`;
    }
    function toggle(head) {
        const key = head.dataset.secTgl;
        const sec = head.closest('[data-sec]');
        const close = !sec.classList.contains('collapsed');
        snapFold(sec);
        sec.classList.toggle('collapsed', close);
        fold(sec, !close);
        head.setAttribute('aria-expanded', String(!close));
        saveLayout(memoryKey, { ...loadLayout(memoryKey, {}), [key]: close });
    }
    function bind(root) {
        const inTools = (e) => !!e.target.closest('.sec-tools');
        root.querySelectorAll('[data-sec-tgl]').forEach((head) => {
            head.addEventListener('click', (e) => { if (inTools(e))
                return; e.stopPropagation(); toggle(head); });
            head.addEventListener('keydown', (e) => {
                if (inTools(e) || (e.key !== 'Enter' && e.key !== ' '))
                    return;
                e.preventDefault();
                e.stopPropagation();
                toggle(head);
            });
        });
    }
    function reveal(el) {
        const head = el?.closest('[data-sec]')?.querySelector(':scope > [data-sec-tgl]');
        if (head && head.parentElement.classList.contains('collapsed'))
            toggle(head);
    }
    return { section, bind, shut, reveal };
}
