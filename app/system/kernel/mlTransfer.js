import { __css } from '../env.js';
import { t as translate } from '../localization/index.js';
await __css(new URL('./mlTransfer.css', import.meta.url).href);
import { esc } from './dom.js';
import { apiGet, apiPatch } from './api.js';
import { OC_KINDS, kindByCode } from './ocKinds.js';
import { toggleMl } from '../shell/shellStore.js';
import { eachLimit } from './eachLimit.js';
const ML_LEVELS = ['eni', 'title', 'full'];
function demoMl() {
    try {
        if (localStorage.getItem('inside.mlDemo') !== '1')
            return null;
    }
    catch {
        return null;
    }
    return {
        level: 'title', file_id: 9000000040002, imported_at: new Date().toISOString(), accepted: false, url: '',
        doubts: [{ field: 'owners[0].share', reason: 'auto_rule:share_whole' }, { field: 'purpose_tp', reason: 'auto_rule:title_claude_v2' }],
        discrepancies: [], disputed: [], fields: ['address', 'eni', 'kind_id', 'owners', 'purpose_tp'],
    };
}
export function mlOf(raw) {
    raw = raw || demoMl();
    if (!raw || !ML_LEVELS.includes(raw.level))
        return null;
    const fields = (list) => (list || []).filter((i) => i && i.field).map((i) => ({
        field: i.field, reason: i.reason || '', fileId: i.ml_file_id ? String(i.ml_file_id) : '', page: Number(i.page) || 1,
    }));
    return {
        level: raw.level,
        fileId: raw.file_id || null,
        importedAt: raw.imported_at || '',
        accepted: raw.accepted === true,
        acceptedAt: raw.accepted_at || '',
        url: raw.url || '',
        doubts: fields(raw.doubts),
        discrepancies: fields(raw.discrepancies),
        disputed: fields(raw.disputed),
        fields: raw.fields || [],
    };
}
const certCounted = (oi) => oi.processStatusId !== 31005;
export function mlStageOf(rec) {
    const list = ((rec && rec.oi) || []).filter(certCounted);
    return {
        status: rec ? Number(rec.statusId) : null,
        movable: !!(rec && rec.movable),
        total: list.length,
        done: list.filter((o) => o.certifiedAt).length,
    };
}
export function mlFlags(rec) {
    const ml = rec && rec.ml;
    return {
        ml: !!ml,
        mlStage: mlStageOf(rec),
        mlUnverified: !!ml && !ml.accepted,
        mlEni: !!ml && ml.level === 'eni',
        mlTitle: !!ml && ml.level === 'title',
        mlFull: !!ml && ml.level === 'full',
        kindUndefined: !!rec && rec.typeCode === 'Undefined',
    };
}
const FILLING = 11;
function stageOf(st) {
    const s = st || {};
    if (s.movable)
        return s.status === FILLING ? { tone: 'pend', parts: null } : { tone: 'closed', parts: null };
    switch (s.status) {
        case FILLING: return { tone: 'pend', parts: ['○', '○'] };
        case 24: return { tone: 'ok', parts: ['✓', '—'] };
        case 26: return { tone: 'pend', parts: ['✓', `${s.done}/${s.total}`] };
        case 25: return { tone: 'ok', parts: ['✓', '✓'] };
        default: return { tone: 'closed', parts: null };
    }
}
export function mlPillHTML(flags, url) {
    const f = flags || {};
    if (!f.ml)
        return '';
    const { tone, parts } = stageOf(f.mlStage);
    const text = parts
        ? `ML · ${translate('ml.stage.oc')} ${parts[0]} · ${translate('ml.stage.oi')} ${parts[1]}`
        : `ML${tone === 'closed' ? ' ✓' : ''}`;
    const body = `<span class="ml-pill-text">${esc(text)}</span>`;
    const cls = `ml-pill ${tone}`;
    const title = translate('ml.pillOpen', { state: translate(`ml.stage.${tone}`) });
    return url
        ? `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(title)}" data-ml-pill>${body}</a>`
        : `<span class="${cls}" title="${esc(title)}" data-ml-pill>${body}</span>`;
}
function mlFieldLabel(field) {
    const oi = oiParse(field);
    if (oi) {
        const head = oi.land ? translate('ml.field.oiLand') : translate('ml.field.oiLetter', { letter: oi.target });
        return oi.sub ? `${head} · ${oiSubLabel(oi.sub)}` : head;
    }
    const m = /^(owners|users)\[(\d+)\]\.(name|share|docs)(\[\d+\])?$/.exec(field || '');
    if (m) {
        return translate('ml.field.party', {
            role: translate(`ml.field.${m[1]}`), n: Number(m[2]) + 1, part: translate(`ml.part.${m[3]}`),
        });
    }
    const key = `ml.field.${rootOf(field)}`;
    const text = translate(key);
    return text === key ? field : text;
}
function mlReasonText(reason) {
    const code = String(reason || '').trim();
    if (!code)
        return translate('ml.reason.unknown');
    if (!/^[a-z0-9_]+(:[a-z0-9_]+)?$/.test(code))
        return code;
    const key = `ml.reason.${code}`;
    const text = translate(key);
    if (text !== key)
        return text;
    return translate(code.startsWith('auto_rule:') ? 'ml.reason.auto_rule' : 'ml.reason.unknown');
}
function rootOf(field) {
    const cut = String(field || '').search(/[[.]/);
    return cut < 0 ? String(field || '') : String(field).slice(0, cut);
}
function haloRoots(rec) {
    const ml = rec && rec.ml;
    if (!ml || ml.accepted)
        return [];
    return [...new Set(ml.doubts.map((d) => rootOf(d.field)))];
}
export function applyMlHalo(rec, ctx) {
    applyOiHalo(rec, ctx);
    if (typeof document === 'undefined')
        return;
    if (review && review.ctx.rec !== rec)
        stopReview();
    if (mlFlags(rec).kindUndefined)
        document.body.dataset.mlKind = 'undefined';
    else
        delete document.body.dataset.mlKind;
    const roots = haloRoots(rec);
    if (roots.length)
        document.body.dataset.mlDoubts = roots.join(' ');
    else
        delete document.body.dataset.mlDoubts;
}
export function clearMl() {
    stopReview();
    if (typeof document === 'undefined')
        return;
    delete document.body.dataset.mlDoubts;
    delete document.body.dataset.mlKind;
}
const fmtDay = (iso) => {
    if (!iso)
        return '';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ru-RU');
};
const choosableKinds = () => OC_KINDS.filter((k) => !k.movable && k.code !== 'Undefined');
function kindChoiceHTML(rec) {
    const options = choosableKinds()
        .map((k) => `<option value="${esc(k.code)}">${esc(k.label)}</option>`).join('');
    return `<div class="ml-kind-pick">
    <select class="input" data-ml-kind-select aria-label="${esc(translate('ml.kindChoose'))}">
      <option value="">${esc(translate('ml.kindChoose'))}</option>${options}
    </select>
    <button type="button" class="btn btn-primary btn-sm" data-ml-kind-apply ${rec.canEdit ? '' : 'disabled'}>${esc(translate('ml.kindApply'))}</button>
  </div>`;
}
function fieldValue(rec, root) {
    const names = (list) => (list || []).map((p) => p.name).filter(Boolean).join(', ');
    switch (root) {
        case 'eni': return rec.eni || '';
        case 'kind_id': return mlFlags(rec).kindUndefined ? translate('ml.kindUndefined') : rec.type || '';
        case 'purpose_tp': return rec.purposeTP || '';
        case 'address': return rec.address || '';
        case 'institution': return rec.institution || '';
        case 'owners': return names(rec.owners);
        case 'users': return names(rec.users);
        default: return '';
    }
}
function isOi(field) {
    return /^oi\./.test(field || '');
}
function oiParse(field) {
    const m = /^oi\.(?:letter:([^.]+)|(land))(?:\.(.+))?$/.exec(field || '');
    return m ? { target: m[1] || '', land: !!m[2], sub: m[3] || '' } : null;
}
const STRUCT_KEY = { walls: 'wallsExt' };
const OI_SUBS = {
    name: { label: 'cards.name' },
    letter: { label: 'cards.letter' },
    year: { label: 'cards.buildYear', sel: '[data-year-field="year"]' },
    area_tp: { label: 'cards.bld.areaOuter', sel: '[data-area="tp"]' },
    area_build: { label: 'cards.bld.areaInner', sel: '[data-area="build"]' },
    floor_count: { label: 'cards.numberFloors', sel: '[data-floors-n]' },
    floors: { label: 'ml.oi.floors', sel: '[id^="floors-"]' },
    height: { label: 'cards.externalHeightLabel', sel: '[data-height="ext"]' },
    aux: { label: 'cards.outbuildingsShort' },
};
function oiSubLabel(sub) {
    if (sub.startsWith('struct:'))
        return translate(`ml.oi.struct.${sub.slice(7)}`);
    return OI_SUBS[sub] ? translate(OI_SUBS[sub].label) : sub;
}
function oiNode(sub) {
    if (typeof document === 'undefined' || !sub)
        return null;
    const root = document.querySelector('#content');
    if (!root)
        return null;
    if (sub.startsWith('struct:')) {
        const key = sub.slice(7);
        return root.querySelector(`[data-struct-field="${STRUCT_KEY[key] || key}"]`);
    }
    const conf = OI_SUBS[sub];
    if (!conf)
        return null;
    const hit = conf.sel && root.querySelector(conf.sel);
    if (hit)
        return hit.closest('.field') || hit;
    const label = translate(conf.label).toLowerCase();
    return [...root.querySelectorAll('.field')].find((f) => {
        const own = f.querySelector(':scope > label, :scope > .lbl');
        return own && own.textContent.trim().toLowerCase().startsWith(label);
    }) || null;
}
function applyOiHalo(rec, ctx) {
    if (typeof document === 'undefined')
        return;
    document.querySelectorAll('[data-ml-hl]').forEach((el) => el.removeAttribute('data-ml-hl'));
    const ml = rec && rec.ml;
    const oi = ctx && ctx.view === 'oi' ? ctx.oi : null;
    if (!ml || !oi)
        return;
    ml.doubts.map((d) => oiParse(d.field)).filter((p) => p && p.sub && isOwnOi(p, oi))
        .forEach((p) => { const el = oiNode(p.sub); if (el)
        el.setAttribute('data-ml-hl', ''); });
}
function isOwnOi(p, oi) {
    return p.land ? oi.card === 'land' : !!oi.letter && p.target === oi.letter;
}
function oiBlockHTML(ml, rec, current) {
    const doubts = ml.doubts.filter((d) => isOi(d.field) && (!current || isOwnOi(oiParse(d.field), current)));
    if (!doubts.length)
        return '';
    const groups = new Map();
    for (const d of doubts) {
        const p = oiParse(d.field);
        const key = p.land ? 'land' : `letter:${p.target}`;
        if (!groups.has(key))
            groups.set(key, { p, rows: [] });
        groups.get(key).rows.push({ sub: p.sub, reason: d.reason });
    }
    const list = [...groups.values()].sort((a, b) => (current && isOwnOi(b.p, current)) - (current && isOwnOi(a.p, current)));
    return list.map(({ p, rows }) => {
        const own = current && isOwnOi(p, current);
        const target = (rec.oi || []).find((o) => (p.land ? o.card === 'land' : o.letter === p.target));
        const title = p.land ? translate('ml.field.oiLand') : translate('ml.field.oiLetter', { letter: p.target });
        return `<section class="ml-block ml-oi${own ? ' ml-oi-own' : ''}">
    <div class="ml-block-head ml-oi-head"><b>${esc(title)}</b><span class="ml-chip check">${rows.length}</span>
      ${!own && target ? `<button type="button" class="ml-link-btn" data-ml-oi-open="${esc(target.id)}">${esc(translate('ml.oi.open'))}</button>` : ''}</div>
    <ul class="ml-fields">${rows.map((r) => `<li>
      <button type="button" class="ml-field check" ${own && r.sub ? `data-ml-go="oi:${esc(r.sub)}"` : 'disabled'}>
        <span class="ml-field-main">
          ${r.sub ? `<span class="ml-field-label">${esc(oiSubLabel(r.sub))}</span>` : ''}
          ${String(r.reason || '').split('; ').map((x) => `<span class="ml-field-note">${esc(x)}</span>`).join('')}
        </span>
        <span class="ml-chip check">${esc(translate('ml.state.check'))}</span>
      </button>
    </li>`).join('')}</ul>
  </section>`;
    }).join('');
}
function fieldRows(rec) {
    const ml = rec.ml;
    const roots = [...new Set([
            ...ml.fields,
            ...(ml.accepted ? [] : ml.doubts.filter((d) => !isOi(d.field)).map((d) => rootOf(d.field))),
            ...ml.discrepancies.map((d) => rootOf(d.field)),
            ...ml.disputed.map((d) => rootOf(d.field)),
        ])];
    const order = ['eni', 'kind_id', 'address', 'purpose_tp', 'tp_date', 'institution', 'owners', 'users', 'plots'];
    roots.sort((x, y) => (order.indexOf(x) + 1 || 99) - (order.indexOf(y) + 1 || 99));
    return roots.map((root) => {
        const doubts = ml.accepted ? [] : ml.doubts.filter((d) => rootOf(d.field) === root);
        const diff = ml.discrepancies.find((d) => rootOf(d.field) === root);
        const back = ml.disputed.find((d) => rootOf(d.field) === root);
        const pick = root === 'kind_id' && mlFlags(rec).kindUndefined;
        const state = back ? 'disputed' : diff ? 'diff' : doubts.length || pick ? 'check' : 'ok';
        const note = pick ? translate('ml.slice.undefinedHint') : back ? back.reason : diff ? translate('ml.state.diffNote', { value: diff.reason || '—' })
            : doubts.map((d) => (d.field === root ? mlReasonText(d.reason) : `${mlFieldLabel(d.field)} — ${mlReasonText(d.reason)}`)).join('; ');
        return { root, state, note, value: fieldValue(rec, root) };
    });
}
function mlPanelHTML(rec, ctx) {
    const ml = rec.ml;
    if (!ml)
        return '';
    const flags = mlFlags(rec);
    const undefinedKind = flags.kindUndefined;
    const rows = fieldRows(rec);
    const toCheck = rows.filter((r) => r.state === 'check' && !(r.root === 'kind_id' && undefinedKind)).length;
    const head = `<header class="ml-head">
    ${mlPillHTML(flags, ml.url)}
    <div class="ml-head-text">
      <b>${esc(ml.accepted ? translate('ml.statusAccepted', { date: fmtDay(ml.acceptedAt) || '' }) : translate('ml.statusPending'))}</b>
      <span class="muted">${esc(translate('ml.importedFrom', { date: fmtDay(ml.importedAt) || '—', file: ml.fileId || '—' }))}</span>
    </div>
    ${ml.url ? `<a class="ml-link" href="${esc(ml.url)}" target="_blank" rel="noopener noreferrer" title="${esc(translate('ml.openDocScan'))}">DocScan ↗</a>` : ''}
  </header>`;
    const steps = [];
    if (undefinedKind) {
        steps.push(`<li class="ml-step-item todo">
      <div class="ml-step-text"><b>${esc(translate('ml.todo.kind'))}</b><span class="muted">${esc(translate('ml.kindUndefinedHint'))}</span></div>
      ${kindChoiceHTML(rec)}
    </li>`);
    }
    if (!ml.accepted) {
        steps.push(`<li class="ml-step-item ${toCheck ? 'todo' : 'done'}">
      <div class="ml-step-text"><b>${esc(toCheck ? translate('ml.todo.check', { n: toCheck }) : translate('ml.todo.checkDone'))}</b>
        <span class="muted">${esc(translate(toCheck ? 'ml.todo.checkHint' : 'ml.todo.checkDoneHint'))}</span></div>
      ${toCheck ? `<button type="button" class="btn btn-primary btn-sm" data-ml-review>${esc(translate('ml.todo.start'))}</button>` : ''}
    </li>`);
        steps.push(`<li class="ml-step-item todo">
      <div class="ml-step-text"><b>${esc(translate('ml.todo.accept'))}</b><span class="muted">${esc(translate('ml.todo.acceptHint'))}</span></div>
    </li>`);
    }
    const todo = steps.length ? `<section class="ml-block">
    <div class="ml-block-head">${esc(translate('ml.todo.title'))}</div>
    <ol class="ml-steps">${steps.join('')}</ol>
  </section>` : '';
    const list = `<section class="ml-block">
    <div class="ml-block-head">${esc(translate('ml.came'))} <span class="muted">${esc(translate('ml.cameHint'))}</span></div>
    <ul class="ml-fields">${rows.map((r) => `<li>
      <button type="button" class="ml-field ${r.state}" data-ml-go="${esc(r.root)}">
        <span class="ml-field-main">
          <span class="ml-field-label">${esc(mlFieldLabel(r.root))}</span>
          <span class="ml-field-value">${esc(r.value || '—')}</span>
          ${r.note ? `<span class="ml-field-note">${esc(r.note)}</span>` : ''}
        </span>
        <span class="ml-chip ${r.state}">${esc(translate(`ml.state.${r.state}`))}</span>
      </button>
      ${r.root === 'kind_id' && !undefinedKind ? `<button type="button" class="ml-field-act" data-ml-kind-open ${rec.canEdit ? '' : 'disabled'}>${esc(translate('ml.kindChange'))}</button>
        <div data-ml-kind-box hidden>${kindChoiceHTML(rec)}</div>` : ''}
    </li>`).join('')}</ul>
  </section>`;
    const onOi = ctx?.view === 'oi';
    const oiBlock = oiBlockHTML(ml, rec, onOi ? ctx.oi : null);
    const oiCount = ml.doubts.filter((d) => isOi(d.field)).length;
    const group = (title, count, body, open) => body ? `<details class="ml-group"${open ? ' open' : ''}>
    <summary class="ml-group-head"><b>${esc(title)}</b>${count ? `<span class="ml-chip check">${count}</span>` : ''}</summary>
    ${body}
  </details>` : '';
    const foot = `<div class="ml-foot">
    <button type="button" class="btn btn-ghost" data-ml-dispute ${ml.accepted ? 'disabled' : ''}>${esc(translate('ml.dispute'))}</button>
    <button type="button" class="btn btn-primary" data-ml-accept ${ml.accepted ? 'disabled' : ''}>${esc(translate('ml.accept'))}</button>
  </div>`;
    if (onOi) {
        const own = oiBlock || `<p class="muted ml-empty">${esc(translate('ml.oiNone'))}</p>`;
        return `<div class="ml-panel">${head}${own}</div>${foot}`;
    }
    return `<div class="ml-panel">${head}${group(translate('ml.groupOc'), toCheck, todo + list, !ml.accepted)}${group(translate('ml.oiTitle'), oiCount, oiBlock, ml.accepted)}</div>${foot}`;
}
const mlCount = (rec) => (rec && rec.ml ? rec.ml.doubts.filter((d) => isOi(d.field) || !rec.ml.accepted).length : 0);
export function mlDrawerConf(ctx, refresh) {
    const rec = ctx.rec;
    if (!rec || !rec.ml)
        return null;
    return {
        key: ctx.view === 'oi' && ctx.oi ? ctx.oi : rec,
        count: () => (ctx.view === 'oi' && ctx.oi && rec.ml
            ? rec.ml.doubts.filter((d) => isOi(d.field) && isOwnOi(oiParse(d.field), ctx.oi)).length : mlCount(rec)),
        muted: () => !!rec.ml && rec.ml.accepted && !rec.ml.doubts.some((d) => isOi(d.field)),
        html: () => mlPanelHTML(rec, ctx),
        bind: (scope) => bindPanel(scope, ctx, refresh),
    };
}
function bindPanel(scope, ctx, refresh) {
    scope.on('click', '[data-ml-go]', (e, el) => showField(el.dataset.mlGo));
    scope.on('click', '[data-ml-oi-open]', (e, el) => ctx.navigate && ctx.navigate({ rest: ['oi', el.dataset.mlOiOpen] }));
    scope.on('click', '[data-ml-review]', () => startReview(ctx, refresh));
    scope.on('click', '[data-ml-kind-open]', () => {
        const box = scope.$('[data-ml-kind-box]');
        if (box)
            box.hidden = !box.hidden;
    });
    scope.on('click', '[data-ml-kind-apply]', (e, el) => {
        const select = el.closest('.ml-kind-pick')?.querySelector('[data-ml-kind-select]');
        if (select && select.value)
            setKind(ctx, select.value);
    });
    scope.on('click', '[data-ml-accept]', () => accept(ctx, refresh));
    scope.on('click', '[data-ml-dispute]', () => dispute(ctx, refresh));
}
function accept(ctx, refresh) {
    const ml = ctx.rec.ml;
    if (!ml || ml.accepted)
        return;
    ml.accepted = true;
    ml.acceptedAt = new Date().toISOString();
    stopReview();
    refresh();
    ctx.host.toast(translate('ml.acceptedToast'), 'ok');
}
async function dispute(ctx, refresh) {
    const ml = ctx.rec.ml;
    const options = [...new Set([...ml.doubts.map((d) => d.field), ...ml.fields])];
    const label = await ctx.host.select({
        title: translate('ml.disputeTitle'),
        options: options.map(mlFieldLabel),
    });
    if (!label)
        return;
    const field = options[options.map(mlFieldLabel).indexOf(label)];
    const comment = await ctx.host.prompt({
        title: translate('ml.disputeTitle'),
        label: `${translate('ml.disputeComment')} — ${label}`,
        okLabel: translate('ml.disputeSend'),
        maxlength: 500,
    });
    if (!comment || !String(comment).trim())
        return;
    ml.disputed = [...ml.disputed.filter((d) => d.field !== field), { field, reason: String(comment).trim() }];
    refresh();
    ctx.host.toast(translate('ml.disputedToast'), 'ok');
}
async function setKind(ctx, code) {
    const rec = ctx.rec;
    const kind = kindByCode(code);
    if (!kind)
        return;
    try {
        const types = await apiGet('/cards/types');
        const type = (types.items || []).find((x) => x.code === code);
        if (!type)
            return;
        await apiPatch(`/cards/${encodeURIComponent(rec.id)}`, [
            { op: 'replace', path: '/version', value: rec.version || '' },
            { op: 'replace', path: '/type_id', value: type.id },
        ]);
        rec.needsReload = true;
        ctx.host.toast(translate('ml.kindSaved'), 'ok');
        ctx.host.navigate({ typeId: kind.id, ocId: rec.id, rest: [], query: {}, replace: true });
    }
    catch (e) {
        ctx.host.toast(translate('ml.kindError', { message: (e && e.message) || '' }), 'warn');
    }
}
export const kindChoices = () => choosableKinds().map((k) => ({ code: k.code, label: k.label }));
export async function setCardsKind(ids, code) {
    const types = await apiGet('/cards/types');
    const type = (types.items || []).find((x) => x.code === code);
    const failed = [];
    let done = 0;
    await eachLimit(ids, 4, async (id) => {
        try {
            const card = await apiGet(`/cards/${encodeURIComponent(id)}`);
            if (!type || !card.type || card.type.code !== 'Undefined')
                return;
            await apiPatch(`/cards/${encodeURIComponent(id)}`, [
                { op: 'replace', path: '/version', value: card.version || '' },
                { op: 'replace', path: '/type_id', value: type.id },
            ]);
            done += 1;
        }
        catch (e) {
            failed.push({ card_id: id, message: e && e.message });
        }
    });
    return { done, failed };
}
function fieldNode(field) {
    if (typeof document === 'undefined')
        return null;
    const root = rootOf(field);
    const all = [...document.querySelectorAll('#content [data-ml-field]')]
        .filter((el) => el.dataset.mlField.split(/\s+/).includes(root));
    const shown = all.find((el) => el.offsetParent !== null);
    if (shown || !all.length)
        return shown || null;
    let card = all[0].closest('.card.collapsed');
    while (card) {
        const head = card.querySelector(':scope > .card-head');
        if (!head)
            break;
        head.click();
        card = card.parentElement && card.parentElement.closest('.card.collapsed');
    }
    return all.find((el) => el.offsetParent !== null) || null;
}
function showField(field) {
    const el = field && (field.startsWith('oi:') ? oiNode(field.slice(3)) : fieldNode(field));
    if (!el)
        return;
    const calm = reducedMotion();
    el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    const ring = document.createElement('div');
    ring.className = 'ml-ring ml-ring-flash';
    document.body.append(ring);
    const place = () => placeRing(ring, ringRect(el));
    place();
    const follow = () => place();
    document.addEventListener('scroll', follow, true);
    setTimeout(() => { document.removeEventListener('scroll', follow, true); ring.remove(); }, calm ? 1200 : 2200);
}
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function controlOf(el) {
    const controls = el.querySelectorAll(':scope > input, :scope > select, :scope > textarea, :scope > .select, :scope > .psel > .psel-value, :scope > .inst-field, :scope > div > input.input');
    return controls.length === 1 ? controls[0] : el;
}
function ringRect(el) {
    const target = controlOf(el);
    const r = target.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 10;
    return { x: r.left, y: r.top, w: r.width, h: r.height, radius };
}
function placeRing(ring, box) {
    const pad = 2;
    ring.style.transform = `translate(${box.x - pad}px, ${box.y - pad}px)`;
    ring.style.width = `${box.w + pad * 2}px`;
    ring.style.height = `${box.h + pad * 2}px`;
    ring.style.borderRadius = `${box.radius + pad}px`;
}
let review = null;
function docFor(rec, doubt) {
    const docs = rec.docs || [];
    return (doubt.fileId && docs.find((d) => d.mlFileId === doubt.fileId))
        || docs.find((d) => /техпаспорт/i.test(d.type || ''))
        || docs[0] || null;
}
function showDoc(ctx, doubt) {
    const doc = docFor(ctx.rec, doubt);
    if (!doc || !ctx.renderViewer)
        return;
    const same = ctx.ui.viewerDoc && ctx.ui.viewerDoc.id === doc.id;
    if (!same) {
        ctx.ui.viewer = { mode: 'doc' };
        ctx.ui.viewerDoc = { scope: 'oc', id: doc.id };
        ctx.renderViewer();
    }
    setTimeout(() => {
        const page = document.querySelector(`#content [data-vpageblk="${doubt.page || 1}"]`);
        if (page)
            page.scrollIntoView({ block: 'start', behavior: 'auto' });
        cutVeil();
    }, same ? 0 : 350);
}
const waitFor = (test, ms) => new Promise((resolve) => {
    const until = Date.now() + ms;
    const tick = () => (test() || Date.now() > until ? resolve(test()) : setTimeout(tick, 50));
    tick();
});
async function startReview(ctx, refresh) {
    const list = ctx.rec.ml ? ctx.rec.ml.doubts : [];
    if (!list.length)
        return;
    stopReview();
    toggleMl(false);
    if (ctx.view !== 'form' && ctx.rec.canEdit) {
        const doc = docFor(ctx.rec, list[0]);
        ctx.ui.viewer = { mode: 'doc' };
        ctx.ui.viewerDoc = doc ? { scope: 'oc', id: doc.id } : null;
        ctx.navigate({ rest: ['form'] });
        await waitFor(() => document.querySelector('#content #fPurpose, #content #fEni'), 2500);
    }
    document.body.classList.add('ml-reviewing');
    const veil = document.createElement('div');
    veil.className = 'ml-veil';
    const ring = document.createElement('div');
    ring.className = 'ml-ring';
    const bar = document.createElement('div');
    bar.className = 'ml-review-bar';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', translate('ml.reviewMode'));
    document.body.append(veil, ring, bar);
    review = { ctx, refresh, list, i: 0, veil, ring, bar, hole: null, glide: 0 };
    const onKey = (e) => {
        if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.composedPath?.()[0] || e.target).closest?.('input, textarea, select, [contenteditable]')) {
            e.preventDefault();
            e.stopImmediatePropagation();
            go(e.key === 'ArrowRight' ? 1 : -1);
            return;
        }
        if (e.key !== 'Escape')
            return;
        e.stopImmediatePropagation();
        stopReview();
    };
    const onMove = () => { if (review && !review.gliding)
        cutVeil(false); };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    review.off = () => {
        window.removeEventListener('keydown', onKey, true);
        document.removeEventListener('scroll', onMove, true);
        window.removeEventListener('resize', onMove);
    };
    bar.addEventListener('click', (e) => {
        const act = e.target.closest('[data-ml-step]');
        if (!act || !review)
            return;
        const step = act.dataset.mlStep;
        if (step === 'exit')
            stopReview();
        else if (step === 'scan' && review.ctx.rec.ml.url)
            window.open(review.ctx.rec.ml.url, '_blank', 'noopener');
        else if (step === 'fix') {
            const el = review.el;
            stopReview();
            const input = el && el.querySelector('input:not([disabled]), select:not([disabled]), textarea');
            if (input)
                input.focus();
        }
        else if (step === 'prev' || step === 'next') {
            go(step === 'next' ? 1 : -1);
        }
        else if (step === 'ok') {
            if (review.i + 1 < review.list.length) {
                review.i += 1;
                drawStep();
            }
            else {
                const { ctx: c } = review;
                stopReview();
                c.host.toast(translate('ml.review.done'), 'ok');
            }
        }
    });
    drawStep();
}
function go(delta) {
    if (!review)
        return;
    const next = review.i + delta;
    if (next < 0 || next >= review.list.length)
        return;
    review.i = next;
    drawStep();
}
function drawStep() {
    if (!review)
        return;
    const d = review.list[review.i];
    document.querySelectorAll('.ml-current').forEach((el) => el.classList.remove('ml-current'));
    const el = fieldNode(d.field);
    review.el = el;
    if (el) {
        el.classList.add('ml-current');
        el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
    showDoc(review.ctx, d);
    cutVeil(review.hole != null);
    setTimeout(() => {
        if (!review)
            return;
        cancelAnimationFrame(review.glide);
        review.gliding = false;
        const r = review.el && review.el.getBoundingClientRect();
        if (r && (r.bottom < 0 || r.top > innerHeight))
            review.el.scrollIntoView({ block: 'center', behavior: 'auto' });
        cutVeil(false);
    }, 520);
    const n = review.list.length;
    const arrow = (dir, glyph, off) => `<button type="button" class="ml-arrow" data-ml-step="${dir}" ${off ? 'disabled' : ''}
      title="${esc(translate(`ml.review.${dir}`))}" aria-label="${esc(translate(`ml.review.${dir}`))}">${glyph}</button>`;
    review.bar.innerHTML = `<span class="ml-nav">${arrow('prev', '‹', review.i === 0)}<span class="ml-step">${esc(translate('ml.review.step', { i: review.i + 1, n }))}</span>${arrow('next', '›', review.i + 1 >= n)}</span>
    <span class="ml-step-field"><b>${esc(mlFieldLabel(d.field))}</b><span>${esc(mlReasonText(d.reason))}</span></span>
    <button type="button" class="btn btn-ghost btn-sm" data-ml-step="scan" ${review.ctx.rec.ml.url ? '' : 'disabled'}>${esc(translate('ml.review.scan'))}</button>
    <button type="button" class="btn btn-ghost btn-sm" data-ml-step="fix">${esc(translate('ml.review.fix'))}</button>
    <button type="button" class="btn btn-primary btn-sm" data-ml-step="ok">${esc(translate('ml.review.ok'))}</button>
    <button type="button" class="ml-step-exit" data-ml-step="exit" title="${esc(translate('ml.review.exit'))}" aria-label="${esc(translate('ml.review.exit'))}">×</button>`;
    const ok = review.bar.querySelector('[data-ml-step="ok"]');
    if (ok)
        ok.focus();
}
function cutVeil(animate = false) {
    if (!review)
        return;
    if (!review.el || !review.el.isConnected) {
        review.el = fieldNode(review.list[review.i].field);
        if (review.el)
            review.el.classList.add('ml-current');
    }
    const el = review.el && review.el.offsetParent !== null ? review.el : null;
    const to = el ? { field: boxOf(el, 12), ring: ringRect(el) } : null;
    cancelAnimationFrame(review.glide);
    review.gliding = false;
    if (!to) {
        paintVeil(null);
        return;
    }
    const from = review.hole;
    if (!animate || !from || reducedMotion()) {
        paintVeil(to);
        return;
    }
    const start = performance.now();
    const ms = 420;
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const mix = (a, b, k) => a + (b - a) * k;
    const lerp = (p, q, k) => Object.fromEntries(Object.keys(q).map((key) => [key, mix(p[key], q[key], k)]));
    review.gliding = true;
    const step = (now) => {
        if (!review)
            return;
        const k = ease(Math.min(1, (now - start) / ms));
        const live = review.el && review.el.isConnected ? { field: boxOf(review.el, 12), ring: ringRect(review.el) } : to;
        paintVeil({ field: lerp(from.field, live.field, k), ring: lerp(from.ring, live.ring, k) });
        if (k < 1)
            review.glide = requestAnimationFrame(step);
        else
            review.gliding = false;
    };
    review.glide = requestAnimationFrame(step);
}
function boxOf(el, pad) {
    const r = el.getBoundingClientRect();
    return { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
}
function paintVeil(hole) {
    const w = innerWidth;
    const h = innerHeight;
    const rect = (b, round) => {
        const x = Math.max(0, b.x);
        const y = Math.max(0, b.y);
        const rw = Math.max(0, Math.min(w, b.x + b.w) - x);
        const rh = Math.max(0, Math.min(h, b.y + b.h) - y);
        const r = Math.min(round, rw / 2, rh / 2);
        if (r <= 0)
            return `M${x} ${y}h${rw}v${rh}h${-rw}Z`;
        return `M${x + r} ${y}h${rw - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${rh - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}`
            + `h${-(rw - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(rh - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
    };
    const viewer = document.querySelector('#content .split:not(.split-closed) > :first-child');
    const holes = [];
    if (viewer && viewer.offsetParent !== null)
        holes.push(rect(boxOf(viewer, 0), 16));
    if (hole)
        holes.push(rect(hole.field, 14));
    review.veil.style.clipPath = holes.length ? `path(evenodd, 'M0 0H${w}V${h}H0Z ${holes.join(' ')}')` : '';
    review.hole = hole;
    review.ring.hidden = !hole;
    if (hole)
        placeRing(review.ring, hole.ring);
}
function stopReview() {
    if (!review)
        return;
    review.off();
    cancelAnimationFrame(review.glide);
    review.veil.remove();
    review.ring.remove();
    review.bar.remove();
    document.body.classList.remove('ml-reviewing');
    document.querySelectorAll('.ml-current').forEach((el) => el.classList.remove('ml-current'));
    review = null;
}
