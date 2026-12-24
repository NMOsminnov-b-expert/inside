import { __css } from '../env.js';
await __css(new URL('./dayPicker.css', import.meta.url).href);
import { isoToRu } from './dateField.js';
import { periodPicker } from './period.js';
import { t } from '../localization/index.js';
import { esc } from './dom.js';
export function bindDayPickers(root, today, incomplete = () => { }) {
    for (const button of root.querySelectorAll('[data-day-picker]')) {
        const field = button.closest('[data-date-field]');
        const date = field.querySelector('input[type=date]');
        const text = field.querySelector('[data-date-text]');
        const open = (e) => {
            if (button.getAttribute('aria-expanded') === 'true')
                return;
            const pop = document.createElement('div');
            pop.className = 'ins-date-picker';
            pop.setAttribute('role', 'dialog');
            pop.setAttribute('aria-label', text.getAttribute('aria-label'));
            pop.setAttribute('popover', 'auto');
            const place = () => {
                const r = field.getBoundingClientRect();
                const gap = 8;
                const left = Math.max(gap, Math.min(r.left, innerWidth - pop.offsetWidth - gap));
                const below = r.bottom + gap;
                const above = r.top - gap - pop.offsetHeight;
                pop.style.left = left + 'px';
                pop.style.top = Math.max(gap, below + pop.offsetHeight + gap <= innerHeight ? below :
                    above >= gap ? above : innerHeight - gap - pop.offsetHeight) + 'px';
            };
            function dismiss() {
                pop.hidePopover?.();
                pop.remove();
                button.setAttribute('aria-expanded', 'false');
                button.focus({ preventScroll: true });
            }
            function choose(value) {
                dismiss();
                text.value = isoToRu(value);
                text.setCustomValidity('');
                date.value = value;
                date.dispatchEvent(new Event('change', { bubbles: true }));
            }
            field.after(pop);
            pop.addEventListener('beforetoggle', e => {
                if (e.newState === 'closed')
                    button.setAttribute('aria-expanded', 'false');
            });
            pop.addEventListener('toggle', e => { if (e.newState === 'closed')
                pop.remove(); });
            pop.addEventListener('keydown', e => {
                if (e.key === 'Escape') {
                    e.stopPropagation();
                    e.preventDefault();
                    dismiss();
                }
            });
            button.setAttribute('aria-expanded', 'true');
            pop.showPopover?.();
            periodPicker(pop, { singleDay: true, today, min: date.min }, { from: date.value }, choose, place);
            pop.insertAdjacentHTML('beforeend', `<div class="pe-grid-f"><button type="button" class="btn btn-ghost btn-sm" data-empty>${esc(t('visit.f.clear'))}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-today>${esc(t('visit.today'))}</button></div>`);
            pop.querySelector('[data-empty]').onclick = () => choose('');
            const current = pop.querySelector('[data-today]');
            current.disabled = !!date.min && today < date.min;
            current.onclick = () => choose(today);
            place();
            if (e?.target === text && !text.readOnly)
                return;
            (pop.querySelector('.edge:enabled') || pop.querySelector('.today:enabled') || pop.querySelector('.pe-title'))?.focus({ preventScroll: true });
        };
        button.onclick = open;
        if (window.matchMedia?.('(max-width: 767px)').matches)
            text.readOnly = true;
        text.onclick = open;
        text.onbeforeinput = () => {
            const popup = field.nextElementSibling;
            if (popup?.matches('.ins-date-picker'))
                popup.hidePopover?.();
        };
        text.onkeydown = e => {
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                open();
            }
        };
        date.addEventListener('dateincomplete', () => incomplete(date));
    }
}
