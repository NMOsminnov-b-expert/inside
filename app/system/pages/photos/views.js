import { tableTools } from '../../kernel/tableTools.js';
import { filterApplyHTML, filterHeadHTML } from '../../kernel/phoneFilters.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { dictionaryLabel } from '../../kernel/dictionaryLabels.js';
import { getFormatLocale, t as translateText, pageText } from '../../localization/index.js';
import { viewSwitchHTML } from '../../kernel/viewSwitch.js';
import { filtersHTML } from './filters.js';
import { phoneSortHTML } from '../../kernel/phoneFilterSheet.js';
import { esc } from '../../kernel/dom.js';
import { fmtEni, plural } from '../../kernel/fmt.js';
import { thumbUrl } from '../../kernel/photoSize.js';
import { ready, isLoading, error as srcError, isFilterEmpty, stacksState, queryAll } from './source.js';
import { cardLetters } from './batch.js';
import { isDecoded, deckFolded } from './stackReveal.js';
import { COLUMNS, GAP, SORTS, isPhone, prefs, state, tileMin } from './model.js';
export function createViews(ctx) {
    const foldDecks = ctx.foldDecks;
    const renderGrid = (...a) => ctx.renderGrid(...a);
    const scope = ctx.scope;
    const picked = ctx.picked;
    const canGroup = (...a) => ctx.canGroup(...a);
    let letters = { cardId: null, map: new Map(), ready: null };
    const inStacks = () => state.stacks && !state.stack;
    const grouped = () => !!state.stack && !isPhone();
    const pageOffset = () => (state.page - 1) * state.pageSize;
    function sliceKeyOf(f) {
        if (f.noDate)
            return 'nodate';
        if (f.noItem)
            return 'noitem';
        if (f.category)
            return 'cat:' + f.category;
        return 'all';
    }
    function slicesHTML() {
        const on = sliceKeyOf(state.filter);
        const chip = (key, label, active, hint) => `<button class="dtbl-slice ${active ? 'active' : ''}"
      data-pho-slice="${key}" title="${esc(hint)}">${esc(label)}</button>`;
        return `<div class="dtbl-slices">
      ${chip('all', translateText('pages.all'), on === 'all', translateText('pages.clear.all.filters'))}
      ${prefs.categories.map((c) => chip('cat:' + c, dictionaryLabel('PhotoCat', c), on === 'cat:' + c, translateText('pages.photo.category.2'))).join('')}
      ${chip('nodate', translateText('pages.no.date'), on === 'nodate', translateText('pages.no.property.state.to.compare.this.photo.with'))}
      ${chip('noitem', translateText('pages.no.building.unit'), on === 'noitem', translateText('pages.photo.is.attached.to.the.card.not.to.a.property.item'))}
    </div>`;
    }
    function sliceLabel(key) {
        if (key.startsWith('cat:'))
            return dictionaryLabel('PhotoCat', key.slice(4));
        return key === 'nodate' ? translateText('pages.no.date') : translateText('pages.no.building.unit');
    }
    function barSectionHTML() {
        if (isPhone())
            return '';
        const on = sliceKeyOf(state.filter);
        const chip = on === 'all' ? '' : `<button class="dtbl-slice active pho-slice-on" data-pho-slice="all" title="${pageText('pages.reset')}">
      ${esc(sliceLabel(on))} <span aria-hidden="true">×</span></button>`;
        return `${chip}<div class="dd pho-slices-dd">
      <button class="btn btn-ghost btn-sm" data-dd-toggle>${pageText('pages.views')} ▾</button>
      <div class="dd-menu pho-slices-menu">${slicesHTML()}</div>
    </div>`;
    }
    function countHTML() {
        if (inStacks()) {
            const f = stacksState(state.filter.q);
            const n = f.total || 0;
            return `<b>${n.toLocaleString(getFormatLocale())}</b>
        <span>${plural(n, translateText('pages.property.with.photos'), translateText('pages.properties.with.photos'), translateText('pages.properties.with.photos.2'))}</span>`;
        }
        return `<b>${ctx.lastTotal.toLocaleString(getFormatLocale())}</b>
      <span>${plural(ctx.lastTotal, translateText('pages.photo'), translateText('pages.photos.2'), translateText('pages.photos.3'))}</span>`;
    }
    const sortHTML = () => (!isPhone() ? '' : phoneSortHTML([{
            label: translateText('pages.sort'), attr: 'data-pho-sort', disabled: inStacks(),
            options: SORTS.map((s, i) => ({ value: i, label: s.label, on: s === state.sort })),
        }]));
    function barHTML() {
        return `<div class="pho-count">
        ${countHTML()}
        ${isFilterEmpty(state.filter) ? '' : `<button class="btn btn-ghost btn-sm" data-pho-reset>${pageText('pages.clear.filters.3')}</button>`}
      </div>
      <div class="pho-tools">
        ${isLoading() ? `<span class="pho-busy">${pageText('common.loading')}</span>` : ''}
        ${isPhone() ? '' : `<select class="select pho-select" data-pho-sort title="${pageText('pages.order')}" ${inStacks() ? 'disabled' : ''}>
          ${SORTS.map((s, i) => `<option value="${i}" ${s === state.sort ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
        </select>`}
        ${isPhone() || state.stacks ? '' : tableTools()}
        ${isPhone() ? `<div class="pho-pview" role="tablist" aria-label="${pageText('pages.views')}">${[['stacks', 'pages.photos.view.stacks'], ['list', 'mobile.ui.rows'], ['ribbons', 'pages.photos.view.ribbons'], ['all', 'pages.photos.view.all']].map(([k, key]) => `<button type="button" role="tab" data-pho-pview="${k}" aria-selected="${state.phoneView === k}">${esc(translateText(key))}</button>`).join('')}</div>` : viewSwitchHTML({
            attr: 'data-pho-mode',
            stacks: state.stacks,
            stacksHint: translateText('pages.stacks.group.photos.by.property'),
            listHint: translateText('pages.feed.all.photos.in.a.list'),
        })}
      </div>`;
    }
    function crumbHTML() {
        if (!state.stack)
            return '';
        const f = state.stack;
        const where = [f.title, f.institution].filter(Boolean).join(' · ');
        return `<div class="pho-crumb">
      <button class="btn btn-ghost btn-sm" data-pho-up>${pageText('pages.all.stacks')}</button>
      <b${f.eni ? ' class="eni"' : ''}>${esc(f.eni ? fmtEni(f.eni) : translateText('pages.no.eni'))}</b>
      <span>${esc(where || f.cardType)}</span>
      ${f.typeId ? `<button class="btn btn-ghost btn-sm" data-pho-card>${pageText('pages.open.card')}</button>` : ''}
    </div>`;
    }
    function photosSkeleton(key) {
        return skeletonHTML({ key, cols: COLUMNS.length, lines: isPhone(), label: translateText('pages.loading.photos') });
    }
    function emptyHTML() {
        const err = srcError();
        if (err)
            return loadErrorHTML(err, { retryAttr: 'data-pho-retry', className: 'pho-empty' });
        if (inStacks()) {
            const f = stacksState(state.filter.q);
            if (!f.loaded || f.loading)
                return photosSkeleton('photos-stacks');
            if (f.error)
                return loadErrorHTML(f.error, { retryAttr: 'data-pho-retry', className: 'pho-empty' });
            return state.filter.q
                ? `<div class="pho-empty"><b>${pageText('pages.nothing.found')}</b><span>${pageText('pages.no.property.matching')}${esc(state.filter.q)}${pageText('pages.has.no.photos')}</span>
          <button class="btn btn-ghost btn-sm" data-pho-reset>${pageText('pages.clear.filters')}</button></div>`
                : `<div class="pho-empty"><b>${pageText('pages.no.properties.with.photos')}</b>
          <span>${pageText('pages.photos.appear.here.when.attached.to.an.appraisal.object.card')}</span></div>`;
        }
        const known = grouped() ? queryAll({ filter: state.filter, sort: state.sort }).ready
            : ready(state.filter, state.sort, state.pageSize);
        if (!known || isLoading())
            return photosSkeleton('photos-list');
        if (isFilterEmpty(state.filter)) {
            return `<div class="pho-empty"><b>${pageText('pages.no.photos.yet')}</b>
        <span>${pageText('pages.detail.no.photos.are.attached.to.properties.within.your.access.scope.photos.appear')}</span></div>`;
        }
        return `<div class="pho-empty"><b>${pageText('pages.nothing.found')}</b>
      <span>${pageText('pages.refine.your.search.or.clear.the.filters')}</span>
      <button class="btn btn-ghost btn-sm" data-pho-reset>${pageText('pages.clear.filters')}</button></div>`;
    }
    const shellHTML = () => `<div class="pho">
    <div class="pho-topline ${isPhone() ? 'search-row' : ''}">
      <h2>${pageText('pages.photos')}</h2>
      <div class="pho-search-box ${isPhone() ? 'search-field' : ''}">
        <input class="pho-search" data-search data-pho-q value="${esc(state.filter.q)}" autocomplete="off"
          placeholder="${pageText('pages.search.by.eni.property.institution.category.or.file')}">
      </div>${isPhone() ? '' : `<div class="pho-bar" data-region-bar>${barHTML()}</div>
      <div class="reg-bar" data-region-slices>${barSectionHTML()}</div>`}${isPhone() ? `<button class="filter-button" data-pho-facets-toggle data-m-filters aria-controls="photos-filters" aria-expanded="${state.facetsOpen}" aria-label="${esc(translateText('pages.filters'))}" aria-haspopup="dialog"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16 M7 12h10 M10 17h4"/></svg></button>` : ''}
    </div>

    <div class="reg-main">
${!isPhone() ? `      <button class="reg-facets-tab" data-pho-facets-toggle aria-controls="photos-filters"
        aria-expanded="${state.facetsOpen}"
        title="${state.facetsOpen ? translateText('pages.hide.filters') : translateText('pages.show.filters')}">
        <span class="reg-facets-tab-arrow ${state.facetsOpen ? '' : 'closed'}">◂</span>
        <span class="reg-facets-tab-label">${pageText('pages.filters')}</span>
      </button>` : ''}

      <aside id="photos-filters" class="reg-facets-wrap ${state.facetsOpen ? '' : 'closed'}" data-pho-facets-wrap>
        <div class="reg-facets">
          ${isPhone() ? filterHeadHTML() : ''}
          <div data-region-facets>${sortHTML()}${filtersHTML(state.filter, prefs.categories)}</div>
          ${isPhone() ? filterApplyHTML() : ''}
        </div>
      </aside>

      <section class="reg-body">
    ${isPhone() ? `<div class="pho-bar" data-region-bar>${barHTML()}</div>` : ''}
    <div data-region-crumb>${crumbHTML()}</div>
    <div data-region-sel></div>
    <!-- Шапка ленты стоит НАД окном прокрутки, а не внутри: внутри она уезжала
         бы вместе со строками, а закреплять её поверх виртуального списка
         значит держать её вне потока строк.
         Но вбок они обязаны ехать вместе, поэтому лежат в общей рамке: раньше
         тело листалось само, а шапка оставалась на месте, и на 1024 три
         последних столбца — учреждение, дата съёмки, размер — уезжали за край
         без всякого признака, что там что-то есть. -->
    <div class="pho-table-box" role="grid">
      <div class="pho-thead" data-region-thead></div>
      <div class="pho-viewport" data-viewport>
        <div class="pho-spacer" data-spacer></div>
        <div class="pho-rows" data-rows></div>
      </div>
    </div>
    <div data-region-pager></div>
      </section>
    </div>
    <div data-region-light></div>
  </div>`;
    const tileHTML = (p, i) => {
        const on = picked.has(p.id);
        const inGroup = grouped();
        const head = inGroup ? letterOf(p) : dictionaryLabel('PhotoCat', p.category);
        const sub = inGroup ? dmy(p.date) : [p.eni ? fmtEni(p.eni) : '', p.date].filter(Boolean).join(' · ');
        return `<div class="pho-tile${on ? ' is-picked' : ''}" data-pho-tile="${esc(p.id)}">
      <button class="stack-tile" data-pho-open="${i}" title="${esc(dictionaryLabel('PhotoCat', p.category))} · ${esc(p.fileName)}">
        <div class="stack-face">${p.url ? imgHTML(thumbUrl(p.url)) : ''}</div>
        <div class="stack-cap"><b>${esc(head)}</b><span>${esc(sub || p.fileName)}</span></div>
      </button>
      ${canGroup() ? `<label class="pho-tile-check photo-check" title="${esc(translateText('photos.group.select'))}">
        <input type="checkbox" data-select="${esc(p.id)}" ${on ? 'checked' : ''}
          aria-label="${esc(translateText('photos.group.selectOne', { name: p.fileName }))}"></label>` : ''}
    </div>`;
    };
    const imgHTML = (src) => (isDecoded(src)
        ? `<img class="is-in" src="${esc(src)}" alt="" decoding="async">`
        : `<img src="${esc(src)}" alt="" loading="lazy" decoding="async">`);
    const dmy = (d) => (d ? d.split('-').reverse().join('.') : '');
    function letterOf(p) {
        if (!p.cardItemId)
            return translateText('photos.stack.noLetter');
        return letters.map.get(String(p.cardItemId)) || '…';
    }
    function ensureLetters(cardId) {
        if (letters.cardId === cardId)
            return letters.ready;
        letters = { cardId, map: new Map(), ready: null };
        const mine = letters;
        mine.ready = cardLetters(cardId)
            .then((list) => {
            if (letters !== mine)
                return;
            list.forEach((l) => mine.map.set(l.id, l.label));
            if (grouped())
                renderGrid();
        })
            .catch(() => { if (letters === mine)
            letters = { cardId: null, map: new Map(), ready: null }; });
        return mine.ready;
    }
    function groupsHTML() {
        let at = 0;
        return ctx.groups.map((g, gi) => {
            const from = at;
            at += g.items.length;
            const label = dictionaryLabel('PhotoCat', g.category);
            return `<section class="pho-group" data-pho-group="${gi}">
        <div class="pho-group-h">
          ${canGroup() ? `<label class="pho-group-check" title="${esc(translateText('photos.stack.selectSection', { cat: label }))}">
            <input type="checkbox" data-select-group="${gi}"
              aria-label="${esc(translateText('photos.stack.selectSection', { cat: label }))}"></label>` : ''}
          <h3>${esc(label)}<span> · ${g.items.length.toLocaleString(getFormatLocale())}</span></h3>
        </div>
        <div class="pho-group-grid">${g.items.map((p, k) => tileHTML(p, from + k)).join('')}</div>
      </section>`;
        }).join('');
    }
    const ribbonHTML = (f) => {
        const shots = f.shots || [];
        return `<div class="pho-ribbon">
      <button class="pho-ribbon-head" data-pho-stack="${f.cardId}">
        <b${f.eni ? ' class="eni"' : ''}>${esc(f.eni ? fmtEni(f.eni) : translateText('pages.no.eni'))}</b><span>${esc(f.title || f.cardType)}</span>
        <em>${f.count.toLocaleString(getFormatLocale())} ›</em>
      </button>
      <div class="pho-ribbon-strip">${shots.map((url, i) => `<button class="pho-ribbon-shot" data-pho-shot="${f.cardId}|${i}" aria-label="${pageText('pages.open.photo')}"><img src="${esc(thumbUrl(url))}" alt="" loading="lazy" decoding="async"></button>`).join('')
            || '<span class="pho-ribbon-shot empty"></span>'}</div>
    </div>`;
    };
    const stackHTML = (f) => {
        if (isPhone() && state.phoneView === 'list') {
            const cover = f.shots?.[0];
            return `<button class="pho-object" type="button" data-pho-stack="${f.cardId}">
        ${cover ? `<img alt="" src="${esc(thumbUrl(cover))}" loading="lazy" decoding="async">` : '<i></i>'}
        <span><b>${esc(f.title || f.cardType)}</b><small${f.eni ? ' class="eni"' : ''}>${esc(f.eni ? fmtEni(f.eni) : translateText('pages.no.eni'))}</small></span>
        <strong>${f.count.toLocaleString(getFormatLocale())}</strong></button>`;
        }
        if (isPhone() && state.phoneView === 'ribbons')
            return ribbonHTML(f);
        const shots = f.shots || [];
        const deck = shots.length ? shots : [null, null, null];
        const folded = foldDecks && deckFolded(f.cardId, shots.length ? shots.map(thumbUrl) : null);
        const card = (url, i) => `<button class="stack-card" style="--i:${i}"${i === 0 ? ' data-top' : ''}
      ${url ? `data-pho-shot="${f.cardId}|${i}"` : 'disabled aria-hidden="true"'}
      title="${url ? translateText('pages.open.photo') : ''}">
      ${url ? `<img${isDecoded(thumbUrl(url)) ? ' class="is-in"' : ''} ${folded ? 'data-src' : 'src'}="${esc(thumbUrl(url))}" alt="" loading="lazy" decoding="async">` : ''}
    </button>`;
        const cards = deck.map(card).reverse().join('');
        return `<div class="stack-tile stack${folded ? ' is-folded' : ''}" data-pho-deck="${f.cardId}"${folded && shots.length ? ' data-deck-wait' : ''}>
      <div class="stack-face">
        ${cards}
        ${shots.length > 1 ? `
          <button class="stack-nav prev" data-pho-deck-turn="-1" title="${pageText('pages.previous.photo')}" aria-label="${pageText('pages.previous.photo')}">‹</button>
          <button class="stack-nav next" data-pho-deck-turn="1" title="${pageText('pages.next.photo')}" aria-label="${pageText('pages.next.photo')}">›</button>` : ''}
        <span class="stack-badge">${f.count.toLocaleString(getFormatLocale())}</span>
      </div>
      <button class="stack-cap stack-cap-btn" data-pho-stack="${f.cardId}"
        title="${pageText('pages.expand.property.to.see.all.photos')}">
        <b${f.eni ? ' class="eni"' : ''}>${esc(f.eni ? fmtEni(f.eni) : translateText('pages.no.eni'))}</b><span>${esc(f.title || f.cardType)}</span>
      </button>
    </div>`;
    };
    function turnDeck(deckEl, step) {
        if (deckEl.classList.contains('is-folded'))
            return;
        const cards = [...deckEl.querySelectorAll('.stack-card')];
        if (cards.length < 2)
            return;
        cards.forEach((c) => {
            const i = (+c.style.getPropertyValue('--i') + step + cards.length) % cards.length;
            c.style.setProperty('--i', i);
        });
    }
    function perRow() {
        if (isPhone() && ['ribbons', 'list'].includes(state.phoneView) && inStacks())
            return 1;
        const vp = scope.$('[data-viewport]');
        const w = vp ? vp.clientWidth - 24 : 0;
        return Math.max(1, Math.floor((w + GAP) / (tileMin() + GAP)));
    }
    function tileWidth(cols) {
        const vp = scope.$('[data-viewport]');
        const w = vp ? vp.clientWidth - 24 : tileMin();
        return Math.max(tileMin(), (w - GAP * (cols - 1)) / cols);
    }
    const rowOpen = (cols) => `<div class="pho-row" style="grid-template-columns:repeat(${cols},minmax(0,1fr));margin-bottom:${GAP}px">`;
    function cell(col, p) {
        switch (col.key) {
            case 'thumb': return p.url
                ? `<img class="pho-td-thumb" src="${esc(thumbUrl(p.url))}" alt="" loading="lazy" decoding="async">`
                : '<span class="pho-td-thumb empty"></span>';
            case 'file': return esc(p.fileName || '—');
            case 'category': return esc(dictionaryLabel('PhotoCat', p.category));
            case 'eni': return esc(fmtEni(p.eni) || '—');
            case 'title': return esc(p.title || '—');
            case 'institution': return esc(p.institution || '—');
            case 'date': return p.date ? esc(p.date.split('-').reverse().join('.')) : '—';
            case 'size': return p.size ? String(Math.round(p.size / 1024)) : '—';
            default: return '';
        }
    }
    return {
        inStacks, grouped, pageOffset, sliceKeyOf, slicesHTML, barSectionHTML, countHTML, barHTML, sortHTML,
        crumbHTML, photosSkeleton, emptyHTML, shellHTML, tileHTML, imgHTML, dmy, letterOf,
        ensureLetters, groupsHTML, stackHTML, turnDeck, perRow, tileWidth, rowOpen, cell, letters,
    };
}
