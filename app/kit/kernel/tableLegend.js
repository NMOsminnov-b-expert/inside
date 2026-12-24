import { esc } from './dom.js';
import { openLayer } from './layers.js';
import { t } from '../localization/index.js';
const icons = {
    all: '<path d="M12 6Q8 2 2 4v15q6-2 10 2 4-4 10-2V4q-6-2-10 2v15"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
};
function icon(key) {
    return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
}
function trigger({ key = 'all', label = t('pages.list.legend'), glyph = icon('all') } = {}) {
    return `<button type="button" class="reg-key" data-key="${key}" aria-expanded="false" aria-controls="reg-legend-panel">
    ${glyph}${esc(label)}${icon('up')}</button>`;
}
export function legendPhoneButton() {
    return `<button type="button" class="reg-key" data-legend aria-haspopup="dialog">${icon('all')}${esc(t('pages.list.legend'))}${icon('up')}</button>`;
}
export function tableLegendHTML(topics, phone = false) {
    const panel = `<div id="reg-legend-panel" class="reg-key-panel" role="region" aria-label="${esc(t('pages.list.legend'))}" ${phone ? '' : 'inert'}>
    <div class="reg-key-tabs">${topics.map(({ key, label }, i) => `<button type="button" data-topic="${key}" aria-pressed="${!i}">${esc(label)}</button>`).join('')}</div>
    ${topics.map(({ key, label, items }, i) => `<div class="reg-key-group" data-group="${key}" aria-label="${esc(label)}" role="group" ${i ? 'hidden' : ''}>
      ${items.map(([mark, text]) => `<div class="reg-key-item"><span aria-hidden="true">${mark}</span><span>${esc(text)}</span></div>`).join('')}
    </div>`).join('')}
  </div>`;
    if (phone)
        return panel;
    return `<div class="reg-legend" role="group" aria-label="${esc(t('pages.list.legend'))}">
    <div class="reg-keys">${topics.map(trigger).join('')}${trigger()}</div>${panel}
  </div>`;
}
function selectTopic(panel, key) {
    for (const button of panel.querySelectorAll('[data-topic]'))
        button.setAttribute('aria-pressed', String(button.dataset.topic === key));
    for (const group of panel.querySelectorAll('[data-group]'))
        group.hidden = group.dataset.group !== key;
    panel.scrollTop = 0;
}
export function bindLegend(scope) {
    let opened;
    function close({ restore = false } = {}) {
        if (!opened)
            return;
        const { button, panel, release } = opened;
        opened = null;
        button.setAttribute('aria-expanded', 'false');
        panel.classList.remove('open');
        panel.inert = true;
        release({ restore });
        window.removeEventListener('resize', close);
    }
    scope.onDocument('click', (event) => {
        const tab = event.target.closest('.reg-key-tabs [data-topic]');
        if (tab)
            return selectTopic(tab.closest('.reg-key-panel'), tab.dataset.topic);
        if (opened?.panel.contains(event.target))
            return;
        const button = event.target.closest('.reg-legend [data-key]');
        const same = opened?.button === button;
        close();
        if (!button || same)
            return;
        const root = button.closest('.reg-legend');
        const panel = root.querySelector('.reg-key-panel');
        const key = button.dataset.key;
        if (key !== 'all')
            selectTopic(panel, key);
        panel.style.setProperty('--key-left', button.offsetLeft + 'px');
        panel.inert = false;
        panel.classList.add('open');
        button.setAttribute('aria-expanded', 'true');
        const release = openLayer({ root, kind: 'legend', source: button, initial: false, close: () => close({ restore: true }) });
        opened = { root, panel, button, release };
        window.addEventListener('resize', close);
    });
    scope.onDocument('focusin', (event) => {
        if (opened && !opened.root.contains(event.target))
            close();
    });
    return close;
}
