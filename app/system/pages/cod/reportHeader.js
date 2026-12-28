import { esc } from '../../kernel/dom.js';
import { tabsHTML } from '../../kernel/tabs.js';
import { t } from '../../localization/index.js';
export function reportHeader(active, { date, filters = '', actions = '' } = {}) {
    const tabs = tabsHTML({
        active, attr: 'data-cod-go', label: t('shell.codReports'), className: 'cod-switch',
        items: [
            { key: 'report', label: t('pages.cod.rep.title') },
            { key: 'higher', label: t('pages.cod.rep.higher.tab'), hint: t('pages.cod.export.title.higher') },
            { key: 'myreports', label: t('pages.cod.bld.list.title'), hint: t('pages.cod.bld.list.sub') },
        ],
    });
    const tools = date ? `<span class="muted" title="${esc(t('pages.cod.rep.date.hint'))}">${esc(t('pages.cod.rep.onDate', { date }))}</span>
    <button type="button" class="btn btn-ghost btn-sm" data-cod-report-export aria-haspopup="dialog">${esc(t('pages.exp.button'))}</button>` : actions;
    return `<div class="cod-rep-bar">
    <div class="cod-rep-top">${tabs}<div class="cod-rep-acts">${tools}</div></div>
    ${filters}
  </div>`;
}
