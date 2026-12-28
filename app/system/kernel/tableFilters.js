import { __css } from '../env.js';
import { maskEditor, numberEditor, textEditor } from './filterInputs.js';
import { MASKS, maskSummary, maskFilter, maskActive, emptyMask } from './colMask.js';
import { pageText, t } from '../localization/index.js';
import { openLayer } from './layers.js';
import { enter, leave, halt, snapFold, fold } from './motion.js';
import { esc } from './dom.js';
import { apiGet } from './api.js';
import { periodPicker, periodText, periodCondition, periodIncludes, localStamp } from './period.js';
import { createSectionState } from './facetsPanel.js';
import { bindPhoneFilterActions } from './phoneFilters.js';
import { dressPhoneFilters, facetChosen, openStep, phonePanel } from './phoneFilterSheet.js';
import { phoneTile } from './phoneIcons.js';
import { bindFacetsResize } from './facetsResize.js';
await __css(new URL('./tableFilters.css', import.meta.url).href);
export function withoutField(filters, key, value) {
    const copy = { ...filters };
    if (value == null || value === '')
        delete copy[key];
    else
        copy[key] = value;
    return copy;
}
export const hasFields = (fields) => !!Object.keys(fields || {}).length;
export function fieldsFromQuery(raw, defs) {
    try {
        const values = JSON.parse(raw);
        const result = {};
        for (const [key, def] of Object.entries(defs)) {
            const v = values?.[key];
            if (!v)
                continue;
            if (def.kind === 'date') {
                const validDay = (s) => !s ||
                    (typeof s === 'string' &&
                        /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
                        Number.isFinite(Date.parse(s)) &&
                        new Date(s).toISOString().slice(0, 10) === s);
                const time = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
                if (v.nil && def.nullable)
                    result[key] = { nil: true };
                else if (validDay(v.from) &&
                    validDay(v.to) &&
                    (v.from || v.to) &&
                    (!v.timed || (def.clock && time(v.start) && time(v.end))))
                    result[key] = {
                        from: v.from || '',
                        to: v.to || '',
                        timed: !!v.timed,
                        ...(v.timed ? { start: v.start, end: v.end } : {}),
                    };
            }
            else if (def.kind === 'number') {
                if ((v.from || v.to) && [v.from, v.to].every((x) => x === '' || (typeof x === 'string' && Number.isFinite(+x))))
                    result[key] = { from: v.from, to: v.to, ...(v.exact && v.from === v.to ? { exact: true } : {}) };
            }
            else if (def.kind === 'list') {
                if (Array.isArray(v) && v.length && v.every((x) => typeof x === 'string'))
                    result[key] = v;
            }
            else if (typeof v === 'string')
                result[key] = v;
            else if (def.kind === 'mask') {
                const mask = MASKS[def.mask];
                const f = {
                    ...emptyMask(mask),
                    fmt: mask.formats.find((x) => x.k === v.fmt)?.k || mask.formats[0].k,
                    free: !!v.free,
                    q: typeof v.q === 'string' ? v.q : '',
                    special: ['empty', 'off'].includes(v.special) ? v.special : null,
                    segs: Array.isArray(v.segs) ? v.segs.slice(0, 6).map((x) => (typeof x === 'string' ? x : '')) : [],
                };
                if (maskActive(f))
                    result[key] = f;
            }
            else if (typeof v.q === 'string' && v.q.trim() && ['eq', 'starts', 'contains'].includes(v.mode))
                result[key] = { q: v.q, mode: v.mode };
        }
        return result;
    }
    catch {
        return {};
    }
}
export const fieldText = (def, v) => !v
    ? ''
    : def.kind === 'date'
        ? periodText(v)
        : Array.isArray(v)
            ? v.map((x) => def.options?.find((o) => String(o.value) === String(x))?.label || x).join(', ')
            : typeof v === 'string'
                ? v
                : def.kind === 'mask'
                    ? maskSummary(MASKS[def.mask], v, pageText)
                    : v.q != null
                        ? (v.mode === 'eq' ? '= ' : v.mode === 'starts' ? t('pages.ft.starts') + ' ' : t('pages.ft.contains') + ' ') + v.q
                        : v.exact
                            ? '= ' + v.from
                            : [v.from !== '' ? t('pages.ft.fromN', { v: v.from }) : '', v.to !== '' ? t('pages.ft.toN', { v: v.to }) : ''].filter(Boolean).join(' ');
const quote = (v) => "'" + String(v).replaceAll("'", "''") + "'";
export function fieldCondition(def, v) {
    if (!v || !def?.path)
        return '';
    const { path, kind, scale = 1 } = def;
    if (kind === 'date')
        return periodCondition(path, v, !!def.clock);
    if (kind === 'mask' && typeof v !== 'string')
        return maskFilter(MASKS[def.mask], v, path);
    if (kind === 'number' && v.exact && v.from !== '' && Number.isFinite(+v.from))
        return path + ' eq ' + Number(v.from) * scale;
    if (kind === 'number')
        return [
            ['ge', v.from],
            ['le', v.to],
        ]
            .filter(([, x]) => x !== '' && Number.isFinite(+x))
            .map(([op, x]) => path + ' ' + op + ' ' + Number(x) * scale)
            .join(' and ');
    if (kind === 'list')
        return v.length ? '(' + v.map((x) => path + ' eq ' + quote(x)).join(' or ') + ')' : '';
    const q = quote((typeof v === 'string' ? v : v.q).toLowerCase());
    if (v.mode === 'eq')
        return 'tolower(' + path + ') eq ' + q;
    return (v.mode === 'starts' ? 'startswith' : 'contains') + '(tolower(' + path + '),' + q + ')';
}
export function fieldConditions(defs, values) {
    return Object.entries(defs)
        .map(([k, d]) => fieldCondition(d, values?.[k]))
        .filter(Boolean)
        .join(' and ');
}
export function matchesFields(defs, values, row) {
    return Object.entries(values || {}).every(([key, v]) => {
        const def = defs[key];
        if (!def || !v)
            return true;
        const value = def.read(row);
        if (def.kind === 'date')
            return periodIncludes(v, localStamp(value));
        if (def.kind === 'number')
            return value != null && (v.from === '' || +value >= +v.from) && (v.to === '' || +value <= +v.to);
        if (def.kind === 'list')
            return v.includes(String(value ?? '—'));
        const text = String(value ?? '').toLowerCase();
        const q = (typeof v === 'string' ? v : v.q).toLowerCase();
        return v.mode === 'eq' ? text === q : v.mode === 'starts' ? text.startsWith(q) : text.includes(q);
    });
}
export async function filterRows(path, filter, signal, search) {
    const rows = [];
    for (;;) {
        const q = new URLSearchParams({ $top: '200', $skip: String(rows.length) });
        if (filter)
            q.set('$filter', filter);
        if (search)
            q.set('$search', search);
        const body = await apiGet(path + '?' + q, { signal });
        const total = body.metadata?.pagination?.total_count;
        if (total == null || total > 2000)
            return null;
        rows.push(...body.items);
        if (rows.length === total)
            return rows;
        if (!body.items.length || rows.length > total)
            return null;
    }
}
let closeCurrent, exiting;
export function showFilter(anchor, def, value, apply) {
    const wasOpen = anchor.classList.contains('ft-open');
    closeCurrent?.();
    if (wasOpen)
        return;
    if (exiting) {
        halt(exiting);
        exiting.remove();
        exiting = null;
    }
    const pop = document.createElement('div');
    pop.className = 'ft-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', def.title);
    pop.dataset.kind = def.kind || 'text';
    const th = anchor.closest('[role=columnheader],.dtbl-th,th,.reg-th') || anchor;
    const tone = def.kind === 'mask' ? 'violet' : def.kind === 'list' ? 'amber' : def.kind === 'number' ? 'teal' : 'blue';
    pop.classList.add('ft-zone-' + tone);
    const title = anchor.title;
    const label = anchor.getAttribute('aria-label');
    anchor.title = t('pages.ft.close') + ' · ' + def.title;
    anchor.setAttribute('aria-label', anchor.title);
    anchor.classList.add('ft-x');
    th.dataset.ftOpen = tone;
    const abort = new AbortController();
    const { signal } = abort;
    const shown = { opacity: 1, transform: 'none' };
    let hidden;
    function place() {
        const rect = th.getBoundingClientRect();
        const trigger = anchor.getBoundingClientRect();
        const w = pop.offsetWidth;
        const x = Math.max(Math.min(rect.left, trigger.left), trigger.right - w + 8);
        const left = Math.max(8, Math.min(x, innerWidth - w - 8));
        pop.style.left = left + 'px';
        const below = innerHeight - rect.bottom - 13;
        const above = rect.top - 13;
        const flip = below < Math.min(pop.scrollHeight, 260) && above > below;
        const origin = Math.max(0, Math.min(w, trigger.left + trigger.width / 2 - left));
        pop.style.transformOrigin = origin + 'px ' + (flip ? 'bottom' : 'top');
        hidden = { opacity: 0, transform: 'translateY(' + (flip ? 4 : -4) + 'px) scale(.98)' };
        pop.style.maxHeight = Math.max(100, flip ? above : below) + 'px';
        pop.style.top = (flip ? Math.max(8, rect.top - pop.offsetHeight - 5) : Math.max(8, rect.bottom + 5)) + 'px';
    }
    function close(focus = false) {
        if (signal.aborted)
            return;
        release({ restore: focus });
        abort.abort();
        pop.inert = true;
        exiting = pop;
        leave(pop, [shown, hidden], {
            done: () => {
                pop.remove();
                if (exiting === pop)
                    exiting = null;
            },
        });
        anchor.classList.remove('ft-open', 'ft-x');
        anchor.title = title;
        if (label == null)
            anchor.removeAttribute('aria-label');
        else
            anchor.setAttribute('aria-label', label);
        delete th.dataset.ftOpen;
        anchor.setAttribute('aria-expanded', 'false');
        closeCurrent = null;
    }
    closeCurrent = close;
    const commit = (v) => {
        close(true);
        apply(v);
    };
    anchor.classList.add('ft-open');
    anchor.setAttribute('aria-expanded', 'true');
    document.body.append(pop);
    document.addEventListener('pointerdown', (e) => {
        if (!pop.contains(e.target) && !anchor.contains(e.target))
            close();
    }, { capture: true, signal });
    const release = openLayer({
        root: pop,
        source: anchor,
        modal: true,
        initial: false,
        close: () => {
            const back = pop.querySelector('.pe-back');
            if (back)
                back.click();
            else
                close(true);
        },
    });
    window.addEventListener('hashchange', () => close(), { signal });
    window.addEventListener('resize', place, { signal });
    document.addEventListener('scroll', (e) => {
        if (!pop.contains(e.target))
            place();
    }, { capture: true, signal });
    const observer = new MutationObserver(() => {
        if (!anchor.isConnected)
            close();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    signal.addEventListener('abort', () => observer.disconnect());
    const load = def.load && (() => def.load(signal));
    if (def.kind === 'date')
        periodPicker(pop, { ...def, load, signal }, value, commit, place);
    else
        editor(pop, { ...def, load, signal }, value, commit, place);
    place();
    enter(pop, [hidden, shown]);
    (pop.querySelector('.colf-swap.on input, .ft-form>.input, .ft-range input, .pe-title, .ft-list input:checked, .ft-list input') || pop.querySelector('.btn-ghost')).focus({
        preventScroll: true,
    });
}
function editor(pop, def, value, commit, place) {
    const find = (s) => pop.querySelector(s);
    pop.insertAdjacentHTML('beforeend', '<div class="ft-form"></div><div class="ft-warning" role="alert"></div><div class="ft-end"><button class="btn btn-sm btn-ghost">' + pageText('cards.phone.reset') + '</button><button class="btn btn-sm btn-primary">' + pageText('cards.apply') + '</button></div>');
    const form = find('.ft-form'), apply = find('.btn-primary');
    let draft = value;
    let timer;
    let pending;
    const update = (next, error = '') => {
        draft = next;
        apply.disabled = !!error;
        find('.ft-warning').textContent = error;
        apply.textContent = t('cards.apply');
        place();
        if (!def.count)
            return;
        clearTimeout(timer);
        pending?.abort();
        if (error || !next || (Array.isArray(next) && !next.length))
            return;
        timer = setTimeout(async () => {
            const controller = new AbortController();
            pending = controller;
            try {
                const n = await def.count(next, controller.signal);
                if (!controller.signal.aborted && Number.isFinite(n))
                    apply.textContent = t('cards.apply') + ' · ' + n;
            }
            catch {
            }
        }, 250);
    };
    def.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        pending?.abort();
    }, { once: true });
    find('.ft-end .btn-ghost').onclick = () => commit(null);
    apply.onclick = () => commit(draft);
    form.onkeydown = (e) => {
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
            e.preventDefault();
            apply.click();
        }
    };
    if (def.kind === 'list') {
        const selected = new Set((value || []).map(String));
        form.innerHTML =
            '<input type="search" class="input" placeholder="' + pageText('pages.ft.find') + '" aria-label="' + pageText('pages.ft.findLabel') + '"><div class="ft-list">' + pageText('cards.loading') + '</div>';
        apply.disabled = true;
        const list = find('.ft-list');
        const render = (items) => {
            if (!pop.isConnected || def.signal?.aborted)
                return;
            const opts = new Map(items.map((x) => [String(x.value), x]));
            for (const v of selected)
                if (!opts.has(v))
                    opts.set(v, { label: v });
            const search = find('input[type=search]');
            if (opts.size <= 7)
                search.remove();
            const empty = document.createElement('div');
            empty.className = 'muted';
            empty.textContent = t('pages.ft.noMatches');
            form.append(empty);
            const renderOptions = () => {
                const q = search.value.toLowerCase().trim();
                const visible = [...opts].filter(([, x]) => String(x.label).toLowerCase().includes(q));
                const shown = visible.filter(([v], i) => i < 500 || selected.has(v));
                if (def.single && !q && !opts.has(''))
                    shown.unshift(['', { label: t('pages.all') }]);
                list.innerHTML =
                    shown
                        .map(([v, x]) => '<label class="reg-facet-opt"><input type="' +
                        (def.single ? 'radio' : 'checkbox') +
                        '" name="' +
                        group +
                        '" value="' +
                        esc(v) +
                        '" ' +
                        (selected.has(v) || (def.single && !selected.size && v === '') ? 'checked' : '') +
                        '><span class="reg-facet-l" title="' +
                        esc(x.label) +
                        '">' +
                        esc(x.label) +
                        '</span><span class="reg-facet-n">' +
                        esc(x.count ?? '') +
                        '</span></label>')
                        .join('') +
                        (visible.length > shown.length ? '<small>' + pageText('pages.ft.more') + '</small>' : '');
                empty.hidden = !!shown.length;
                place();
            };
            const group = 'ft-choice-' + ++nextList;
            search.oninput = renderOptions;
            list.onchange = (e) => {
                const el = e.target;
                if (def.single)
                    selected.clear();
                if (el.checked && (!def.single || el.value))
                    selected.add(el.value);
                else
                    selected.delete(el.value);
                update(selected.size ? [...selected] : null);
            };
            if (def.hint || (!def.single && !def.inline)) {
                const hint = document.createElement('small');
                hint.className = 'muted';
                hint.textContent = def.hint || t('pages.ft.anyOf');
                form.append(hint);
            }
            renderOptions();
            update(value);
        };
        if (def.options)
            render(def.options);
        else
            def
                .load()
                .then((rows) => {
                if (!rows) {
                    list.textContent = t('pages.ft.narrow');
                    return;
                }
                const counts = new Map();
                for (const row of rows) {
                    const v = String(def.read(row) ?? '—');
                    counts.set(v, (counts.get(v) || 0) + 1);
                }
                render([...counts].map(([v, count]) => ({ value: v, label: def.optionLabel?.(v) || v, count })));
            })
                .catch(() => {
                list.textContent = t('pages.ft.loadFailed');
            });
    }
    else if (def.kind === 'number')
        numberEditor(form, def, value, update);
    else if (def.kind === 'mask')
        maskEditor(form, def, value, update);
    else
        textEditor(form, def, value, update);
}
let nextList = 0;
function bindInline(section, button, def, value, apply) {
    const field = document.createElement('div');
    field.className = 'reg-facet-body ft-inline';
    section.append(field);
    button.setAttribute('aria-expanded', 'false');
    let controller, step;
    function close(done) {
        if (step) {
            const leaving = step;
            step = null;
            controller?.abort();
            controller = null;
            button.setAttribute('aria-expanded', 'false');
            leaving.leave(() => {
                if (!controller)
                    field.replaceChildren();
                if (typeof done === 'function')
                    done();
            });
            return;
        }
        controller?.abort();
        snapFold(section);
        controller = null;
        button.setAttribute('aria-expanded', 'false');
        section.classList.remove('open');
        field.inert = true;
        const clear = () => field.replaceChildren();
        if (!fold(section, false, { done: clear }))
            clear();
    }
    function commit(next) {
        if (!step) {
            close();
            apply(next);
            return;
        }
        const text = button.querySelector('.ft-value');
        button.classList.toggle('ft-on', !!next);
        if (text && next)
            text.textContent = fieldText(def, next);
        close(() => apply(next));
    }
    function reveal() {
        const pane = section.closest('.reg-facets, .up-filters');
        if (!controller || !pane || !section.isConnected)
            return;
        const room = pane.getBoundingClientRect();
        const bounds = section.getBoundingClientRect();
        const head = pane.querySelector('.reg-facets-head,summary')?.offsetHeight || 0;
        const bottom = pane.querySelector('.filter-apply')?.offsetHeight || 0;
        const top = field.querySelector('.pe-time-line:has(.pe-inputs)')?.getBoundingClientRect().top ?? bounds.top;
        const move = Math.min(bounds.bottom - room.bottom + bottom + 10, top - room.top - head - 10);
        if (move > 0)
            pane.scrollTop += move;
    }
    button.onclick = (e) => {
        e.stopPropagation();
        if (controller)
            return close();
        snapFold(section);
        field.replaceChildren();
        field.inert = false;
        controller = new AbortController();
        const { signal } = controller;
        button.setAttribute('aria-expanded', 'true');
        const phone = !!phonePanel(section);
        if (!phone)
            section.classList.add('open');
        const options = { ...def, inline: true, signal, load: def.load && (() => def.load(signal)) };
        let phase = 'building';
        const ready = () => {
            phase = 'ready';
            reveal();
        };
        const resize = () => {
            if (phase === 'building' || signal.aborted)
                return;
            if (phone) {
                step?.fit(true);
                return;
            }
            if (phase === 'ready')
                return reveal();
            snapFold(section);
            if (!fold(section, true, { done: ready }))
                ready();
        };
        if (def.kind === 'date')
            periodPicker(field, options, value, commit, resize);
        else
            editor(field, options, value, commit, resize);
        if (def.count || (def.load && !def.options && def.kind !== 'number')) {
            const observer = new MutationObserver(() => {
                if (!section.isConnected)
                    close();
            });
            observer.observe(document.body, { childList: true, subtree: true });
            signal.addEventListener('abort', () => observer.disconnect(), { once: true });
        }
        phase = 'opening';
        if (phone) {
            step = openStep(section, field, { title: def.title, own: true, close, reset: value ? () => commit(null) : null });
            return;
        }
        if (!fold(section, true, { done: ready }))
            ready();
    };
    section.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !controller)
            return;
        e.preventDefault();
        e.stopPropagation();
        const back = field.querySelector('.pe-back');
        if (back)
            back.click();
        else {
            close();
            button.focus({ preventScroll: true });
        }
    });
}
const funnel = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2 3h12l-4.5 5.5V13l-3 1.5V8.5z" fill="currentColor"/></svg>';
export function bindTableFilters(root, { id, defs, values = {}, groups = [], rail, change, load, count, cols = [], headers, extras = {}, badge = {}, inlineText = false }) {
    if (!root)
        return;
    const descriptor = (key) => ({
        ...defs[key],
        title: title(key),
        count: count && ((v, signal) => count(key, v, signal)),
        load: defs[key].load || (load && ((signal) => load(key, signal))),
        read: defs[key].read || ((row) => row[defs[key].path]),
    });
    const apply = (key) => (v) => change(withoutField(values, key, v), key, v);
    const title = (k) => defs[k]?.title || cols.find((c) => c.key === k)?.label || k;
    for (const th of headers || root.querySelectorAll('[role=columnheader][data-col],.dtbl-th[data-col],th[data-col]')) {
        const key = th.dataset.col;
        if (!Object.hasOwn(defs, key) || defs[key].sideOnly)
            continue;
        let b = th.querySelector('.ft-fun');
        if (!b) {
            b = document.createElement('button');
            b.type = 'button';
            b.className = 'ft-fun';
            b.innerHTML = funnel;
            b.setAttribute('aria-label', t('cards.filter') + ' · ' + title(key));
            b.setAttribute('aria-haspopup', 'dialog');
            b.onpointerdown = (e) => e.stopPropagation();
            b.onmousedown = (e) => e.stopPropagation();
            th.classList.add('ft-th');
            const grip = th.querySelector(':scope > [data-col-grip],:scope > .col-grip');
            th.insertBefore(b, grip);
        }
        b.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            showFilter(b, descriptor(key), values[key], apply(key));
        };
        b.title = b.getAttribute('aria-label') + (values[key] ? ' · ' + fieldText(defs[key], values[key]) : '');
        b.classList.toggle('on', !!values[key]);
        th.classList.toggle('ft-active', !!values[key]);
    }
    if (!rail)
        return;
    bindFacetsResize(rail, id);
    bindPhoneFilterActions(rail);
    const labels = { ...badge };
    for (const [key, v] of Object.entries(values || {})) {
        if (v == null || v === '' || (Array.isArray(v) && !v.length))
            continue;
        if (defs[key] && badge[key] !== false)
            labels[key] = title(key) + ' · ' + fieldText(defs[key], v);
    }
    filterBadge(rail, labels);
    const original = new Map();
    for (const btn of rail.querySelectorAll('.reg-facet-h:not([data-ft])')) {
        const attr = [...btn.attributes].find((a) => a.name.startsWith('data-'));
        if (attr) {
            const section = btn.closest('.reg-facet');
            btn.setAttribute('aria-expanded', String(section.classList.contains('open')));
            original.set(attr.value, section);
        }
    }
    for (const [key, el] of Object.entries(extras))
        if (el)
            original.set(key, el);
    rail.classList.add('ft-inner');
    const scroll = rail.scrollTop;
    const sheet = phonePanel(rail);
    const zones = document.createDocumentFragment();
    const groupState = createSectionState('groups.' + id);
    groups.forEach(([name, keys, icon], i) => {
        const index = zones.childElementCount;
        const group = String(i);
        const zone = document.createElement('section');
        zone.className = 'ft-zone ft-zone-' + ['blue', 'violet', 'teal', 'amber'][index % 4];
        zone.innerHTML =
            '<button type="button" class="ft-zone-head">' +
                (sheet
                    ? phoneTile(['blue', 'violet', 'green', 'amber'][index % 4], icon || ['doc', 'who', 'chart', 'tune'][index % 4])
                    : '<span class="ft-zone-index">' + (index + 1) + '</span>') +
                '<b>' +
                esc(name) +
                '</b><span class="pill-mini pill-pend"></span><span class="chev" aria-hidden="true">▾</span></button><div class="ft-zone-body"></div>';
        const h = zone.firstChild, body = zone.lastChild;
        const draw = () => {
            const shut = !groupState.isOpen(group, 0, true);
            zone.classList.toggle('collapsed', shut);
            h.setAttribute('aria-expanded', String(!shut));
            body.inert = shut;
        };
        h.onclick = () => {
            groupState.toggle(group, !zone.classList.contains('collapsed'));
            draw();
        };
        draw();
        let count = 0;
        for (const key of keys.split(' ')) {
            const existing = original.get(key);
            if (existing) {
                body.append(existing);
                if (sheet ? facetChosen(existing) : existing.querySelector('input:checked:not([value=""]),.pill-mini,option:checked:not([value=""])'))
                    count++;
                continue;
            }
            const def = defs[key];
            if (!['list', 'number', 'date'].includes(def?.kind) && !(inlineText && def?.kind === 'text'))
                continue;
            const b = document.createElement('button'), v = values[key];
            b.type = 'button';
            b.className = 'reg-facet-h' + (v ? ' ft-on' : '');
            b.dataset.ft = key;
            b.dataset.ftKind = def.kind;
            const word = { date: 'pages.anyPeriod', number: 'pages.any', list: 'pages.all' }[def.kind] || (sheet && 'pages.any');
            const empty = word ? t(word) : '';
            const label = v ? fieldText(def, v) : empty;
            b.innerHTML =
                '<span class="chev">▾</span>' + esc(title(key)) + '<span class="ft-value">' + esc(label) + '</span>';
            b.title = title(key) + (label ? ' · ' + label : '');
            const section = document.createElement('div');
            section.className = 'reg-facet ft-inline-section';
            section.append(b);
            if (def.section)
                b.dataset.section = key;
            bindInline(section, b, descriptor(key), v, apply(key));
            if (v)
                count++;
            body.append(section);
        }
        if (!body.children.length)
            return;
        h.children[2].hidden = !count;
        h.children[2].textContent = count;
        zones.append(zone);
    });
    rail.querySelectorAll(':scope > .ft-zone').forEach((el) => el.remove());
    rail.insertBefore(zones, rail.querySelector(':scope > .filter-apply'));
    rail.scrollTop = scroll;
    if (sheet)
        dressPhoneFilters(rail, id, Object.values(labels).filter(Boolean).length);
}
export function railHTML(state) {
    const open = state.railOpen ?? false;
    return `<button type="button" class="reg-facets-tab" data-ft-toggle data-m-filters aria-expanded="${open}"><span class="reg-facets-tab-arrow ${open ? '' : 'closed'}">◂</span><span class="reg-facets-tab-label">${pageText('pages.filters')}</span></button>
 <aside class="reg-facets-wrap ${open ? '' : 'closed'}" data-ft-wrap><div class="reg-facets"><div class="reg-facets-head"><b>${pageText('pages.filters')}</b><button type="button" class="btn btn-sm btn-ghost" data-ft-reset>${pageText('cards.phone.reset')}</button></div></div></aside>`;
}
export function connectRail(root, state, config) {
    const toggle = root.querySelector('[data-ft-toggle]');
    if (!toggle)
        return;
    const wrap = root.querySelector('[data-ft-wrap]');
    wrap.inert = !state.railOpen;
    toggle.onclick = () => {
        state.railOpen = wrap.classList.toggle('closed') === false;
        wrap.inert = !state.railOpen;
        toggle.setAttribute('aria-expanded', String(state.railOpen));
        toggle.querySelector('.reg-facets-tab-arrow').classList.toggle('closed', !state.railOpen);
    };
    wrap.querySelector('[data-ft-reset]').onclick = () => config.change({});
    bindTableFilters(root, { ...config, values: config.values || state.fields, rail: wrap.firstChild });
}
export function filterBadge(rail, labels) {
    const lines = Object.values(labels).filter(Boolean);
    const count = rail.closest('.reg-facets')?.querySelector('[data-filter-sheet-count]');
    if (count) {
        count.hidden = !lines.length;
        count.textContent = lines.length ? String(lines.length) : '';
        count.title = lines.join('\n');
    }
    const tab = rail.closest('.reg-facets-wrap')?.previousElementSibling;
    const button = tab?.matches('.reg-facets-tab') ? tab : rail.closest('.up-filters')?.querySelector('summary');
    if (!button)
        return;
    const caption = button.querySelector('.reg-facets-tab-label');
    let mark = button.querySelector('.ft-count');
    if (!lines.length) {
        if (!mark)
            return;
        mark.remove();
        caption?.removeAttribute('title');
        if (button.dataset.ftLabel != null) {
            button.setAttribute('aria-label', button.dataset.ftLabel);
            delete button.dataset.ftLabel;
        }
        else
            button.removeAttribute('aria-label');
        if (button.dataset.ftTitle != null) {
            button.title = button.dataset.ftTitle;
            delete button.dataset.ftTitle;
        }
        return;
    }
    if (!mark) {
        mark = document.createElement('span');
        mark.className = 'ft-count';
        mark.setAttribute('aria-hidden', 'true');
        button.prepend(mark);
        button.dataset.ftTitle = button.title;
        if (button.hasAttribute('aria-label'))
            button.dataset.ftLabel = button.getAttribute('aria-label');
    }
    mark.textContent = String(lines.length);
    const label = pageText('pages.filters') + ' · ' + lines.length;
    button.setAttribute('aria-label', label);
    mark.title = button.title = [label, ...lines].join('\n');
    if (caption)
        caption.title = button.title;
}
export async function filterTotal(path, filter, signal, search) {
    const q = new URLSearchParams({ $top: '1' });
    if (filter)
        q.set('$filter', filter);
    if (search)
        q.set('$search', search);
    return (await apiGet(path + '?' + q, { signal })).metadata?.pagination?.total_count;
}
