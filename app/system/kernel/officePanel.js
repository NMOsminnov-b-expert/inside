import { esc } from './dom.js';
import { toast } from './toast.js';
import { t } from '../localization/index.js';
const filesLocked = () => document.body.hasAttribute('data-op-files');
const label = key => esc(t('office.' + key));
export function csvOptions(book) {
    if (!book.bytes)
        return '';
    const select = (key, values) => `<label>${label(key)}
    <select class="select" data-ox-param="${key}">${values.map(([value, text]) => `<option value="${value}" ${book[key] === value ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;
    return `<div class="ox-options">
    ${select('encoding', [['utf-8', 'UTF-8'], ['windows-1251', 'Windows-1251']])}
    ${select('delimiter', [[';', label('semi')], [',', label('comma')], ['\t', label('tab')]])}
  </div>`;
}
export function copyControl() {
    return filesLocked() || !navigator.clipboard?.writeText ? '' :
        `<button type="button" class="btn btn-ghost btn-sm" data-ox-copy title="${label('copy')}" aria-label="${label('copy')}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 9h11v12H9z M5 16H3V3h12v2"/></svg></button>`;
}
export async function copyValue(value) {
    if (!value || filesLocked())
        return;
    try {
        await navigator.clipboard.writeText(value);
        toast(t('mobile.map.copied'), 'ok');
    }
    catch {
        toast(t('office.copyFail'), 'warn');
    }
}
export function mountOfficePanel(host, html) {
    const stage = host.closest('[data-vstage], [data-cmp-stage]');
    if (!stage)
        return null;
    let panel = stage.nextElementSibling;
    if (!panel?.matches('.ox-panel')) {
        if (!html)
            return null;
        panel = document.createElement('aside');
        panel.className = 'ox-panel';
        stage.after(panel);
    }
    if (!html) {
        panel.remove();
        return null;
    }
    panel.innerHTML = html;
    return panel;
}
function groupOf(title) {
    if (/осмотр|состояни|примечан|комментар|inspection|condition|notes|кароо|абалы|эскертүү/i.test(title))
        return 'inspection';
    if (/площад|стоимост|цен[аы]|сумм|объ[её]м|area|amount|price|cost|аянт|нарк/i.test(title))
        return 'metrics';
    if (/объект|инвент|адрес|инв\.|наименован|address|property|inventory|дарек/i.test(title))
        return 'object';
    return 'fields';
}
export function rowDetails(sheet, row, header, column, prev, next) {
    const groups = new Map();
    for (const [c, cell] of [...(sheet.rows.get(row) || [])].sort(([a], [b]) => a - b)) {
        const title = (row !== header && sheet.rows.get(header)?.get(c)?.text) || column(c);
        const key = groupOf(title);
        if (!groups.has(key))
            groups.set(key, []);
        groups.get(key).push(`<div class="ox-field"><dt>${esc(title)}</dt><dd>${esc(cell.text)}</dd></div>`);
    }
    const keys = ['object', 'metrics', 'inspection', 'fields'].filter(key => groups.has(key));
    return `<div class="ox-panel-top"><b>${esc(t('office.rowTitle', { n: row + 1 }))}</b>
    <button type="button" class="btn btn-ghost btn-sm" data-ox-row="-1" ${prev == null ? 'disabled' : ''} aria-label="${label('prevRow')}">↑</button>
    <button type="button" class="btn btn-ghost btn-sm" data-ox-row="1" ${next == null ? 'disabled' : ''} aria-label="${label('nextRow')}">↓</button>
    <button type="button" class="btn btn-ghost btn-sm" data-ox-close aria-label="${label('close')}">×</button></div>
    ${keys.map((key, i) => `<details open class="ox-group ox-${key}"><summary><b>0${i + 1}</b>${label(key)}</summary><dl>${groups.get(key).join('')}</dl></details>`).join('')}`;
}
export function bindReading(host, state) {
    const viewer = host.closest('.viewer');
    const toggle = viewer?.querySelector('[data-ox-read]');
    if (!toggle)
        return;
    const apply = () => {
        viewer.classList.toggle('ox-reading', !!state.reading);
        toggle.setAttribute('aria-pressed', String(!!state.reading));
        toggle.title = toggle.ariaLabel = t(state.reading ? 'office.pages' : 'office.read');
        if (!state.reading) {
            mountOfficePanel(host, '');
            return;
        }
        const titles = [...viewer.querySelectorAll('.vstage .od-flow :is(h1,h2,h3,h4,h5,h6)')];
        if (!titles.length)
            titles.push(...viewer.querySelectorAll('.vstage [data-office-page]'));
        const panel = mountOfficePanel(host, `<div class="ox-panel-top"><b>${label('outline')}</b>
      <button type="button" class="btn btn-ghost btn-sm" data-ox-close aria-label="${label('close')}">×</button></div>
      ${titles.map((el, i) => `<button type="button" class="ox-link" data-ox-jump="${i}">${el.dataset.officePage || esc(el.textContent)}</button>`).join('')}`);
        if (panel)
            panel.onclick = e => {
                const jump = e.target.closest('[data-ox-jump]');
                if (jump)
                    titles[Number(jump.dataset.oxJump)]?.scrollIntoView({ block: 'start' });
                if (e.target.closest('[data-ox-close]'))
                    toggle.click();
            };
    };
    toggle.onclick = () => { state.reading = !state.reading; apply(); };
    if (state.reading && !viewer.classList.contains('ox-reading'))
        queueMicrotask(apply);
}
