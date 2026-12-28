import { t as translate } from '../localization/index.js';
let bound = false;
function sync(input) {
    const box = input.parentElement;
    if (box && box.classList.contains('qfield')) {
        box.classList.toggle('has-value', input.value !== '');
    }
}
export function equipSearch(root) {
    root.querySelectorAll('input[data-search]').forEach((input) => {
        const box = input.parentElement;
        if (!box || !box.classList.contains('qfield')) {
            const wrap = document.createElement('span');
            wrap.className = 'qfield';
            input.replaceWith(wrap);
            wrap.appendChild(input);
            wrap.insertAdjacentHTML('beforeend', `<button class="qfield-x" type="button" tabindex="-1" title="${translate('cards.clear')}" aria-label="${translate('cards.clear')}">×</button>`);
        }
        sync(input);
    });
}
export function bindSearchClear() {
    if (bound)
        return;
    bound = true;
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.qfield-x');
        if (!btn)
            return;
        const input = btn.parentElement.querySelector('input');
        if (!input)
            return;
        input.value = '';
        sync(input);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.focus();
    });
    document.addEventListener('input', (e) => {
        const el = e.target;
        if (el && el.hasAttribute && el.hasAttribute('data-search'))
            sync(el);
    });
}
