import { t, getFormatLocale } from '../localization/index.js';
export function bindPhoneDates(root) {
    root.querySelectorAll('.ps-calendar input[type=date]').forEach((field) => {
        const format = new Intl.DateTimeFormat(getFormatLocale(), {
            day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
        });
        const sync = () => {
            const date = field.valueAsDate;
            field.previousElementSibling.textContent = date ? format.format(date) : t('mobile.screen.notSet');
            field.parentElement.classList.toggle('filled', !!date);
        };
        sync();
        field.addEventListener('input', sync);
        field.addEventListener('change', sync);
    });
}
