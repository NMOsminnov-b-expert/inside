import { t } from '../localization/index.js';
import { countLabel, itemGroups } from '../stubs.js';
const count = (n, kind) => n ? `${n} ${countLabel(kind, n)}` : '';
function itemsSummary(items) {
    const groups = itemGroups(items);
    const plots = groups.find(g => g.kind === 'land')?.rows.length || 0;
    const letters = groups.find(g => g.kind === 'letters')?.rows.length || 0;
    return [count(plots, 'plot'), count(letters, 'items'), count(items.length - plots - letters, 'object')]
        .filter(Boolean).join(' · ');
}
function summaryText(card, rec) {
    if (card.matches('.oc-location'))
        return rec.city || rec.district || rec.region;
    if (card.matches('.cs-card'))
        return count(Number(card.dataset.classCount), 'class');
    if (card.querySelector('[data-oi-cols-dd]'))
        return itemsSummary(rec.oi || []);
    if (card.querySelector('.parties-table'))
        return count(rec.owners?.length, 'owner');
    return '';
}
export function equipSectionGroup(root) {
    const grow = root.querySelector('.split > .grow');
    if (!grow || root.querySelector('.oc-fold-all'))
        return;
    const cards = [...grow.querySelectorAll('.card:has(> .card-head)')].filter(card => !card.parentElement.closest('.card') && !card.closest('[hidden]'));
    if (cards.length < 2)
        return;
    const nav = root.querySelector('.card-nav');
    const plate = root.querySelector('#ctxPlateWrap:has(.ctx-oi)');
    const controls = nav?.querySelector(':scope > .tabs') || root.querySelector('.view-head-actions');
    if (!controls && !plate)
        return;
    nav?.setAttribute('data-no-glide', '');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'oc-fold-all';
    button.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="m7 9 5-5 5 5"/><path d="m7 15 5 5 5-5"/></svg><span></span>`;
    const shouldExpand = () => cards.some(card => card.classList.contains('collapsed'));
    const sync = () => {
        const expand = shouldExpand();
        button.classList.toggle('is-collapse', !expand);
        button.title = t(expand ? 'pages.expand.all' : 'pages.collapse.all');
        button.setAttribute('aria-label', button.title);
        button.lastElementChild.textContent = button.title;
    };
    button.onclick = () => {
        const expand = shouldExpand();
        for (const card of cards) {
            if (card.classList.contains('collapsed') === expand)
                card.querySelector(':scope > .card-head').click();
        }
    };
    const place = () => {
        if (plate)
            plate.querySelector('.ctx-actions')?.prepend(button);
        else if (nav)
            controls.append(button);
        else
            controls.prepend(button);
    };
    const observer = new MutationObserver(() => {
        if (!button.parentElement || (plate && !plate.contains(button)))
            place();
        sync();
    });
    if (plate)
        observer.observe(plate, { childList: true });
    for (const card of cards)
        observer.observe(card, { attributes: true, attributeFilter: ['class'] });
    sync();
    place();
}
export function equipPropertySections(root, rec) {
    const grow = root.querySelector('.split > .grow');
    if (!grow)
        return;
    equipSectionGroup(root);
    if (grow.classList.contains('oc-general') || !grow.querySelector(':scope > .oc-location'))
        return;
    grow.classList.add('oc-general');
    const cards = [...grow.querySelectorAll(':scope > .card:has(> .card-head)')];
    for (const card of cards) {
        const head = card.querySelector(':scope > .card-head');
        const hint = head.querySelector(':scope > .hint');
        const body = card.querySelector(':scope > .card-body-wrap');
        if (hint && body) {
            hint.classList.add('oc-section-help');
            body.prepend(hint);
        }
        const balance = head.querySelector('[data-bal-summary]');
        if (balance)
            balance.hidden = false;
        const text = summaryText(card, rec);
        if (text) {
            const summary = document.createElement('span');
            summary.className = 'oc-summary';
            summary.textContent = text;
            summary.title = text;
            head.querySelector('h3').after(summary);
        }
        const add = head.querySelector('.dd > .btn-ghost[data-dd-toggle]');
        if (add)
            add.title = add.textContent.trim();
        const readonly = head.querySelector('.oc-loc-readonly');
        if (readonly)
            readonly.title = readonly.textContent;
        readonly?.insertAdjacentHTML('afterbegin', '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/></svg>');
    }
}
