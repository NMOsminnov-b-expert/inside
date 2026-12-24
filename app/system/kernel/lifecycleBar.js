import { t as translate } from '../localization/index.js';
import { STATUS_LINE, MECHANISM_LINE, beforeMechanismInspection, isMechanism, isPriorStep, statusMoves } from './statusStage.js';
import { esc } from './dom.js';
import { isCardReadOnly } from './cardReadOnly.js';
import { cardStatusLabel, statusTone } from './chip.js';
import { plural } from './fmt.js';
import { glideFrom, measure, motionCalm, panelSpring } from './motion.js';
import { bindStatusPulse, pulseStatus } from './lifecyclePulse.js';
import { paintStatus, statusProgress } from './lifecycleShape.js';
const LINE_LABEL = {
    11: translate('cards.statusFilling'),
    24: translate('cards.statusMlCheck'),
    26: translate('cards.short.oiOnCheck'),
    25: translate('cards.statusOiCertified'),
    12: translate('cards.statusVerifiedDocs'),
    21: translate('cards.statusSentInspection'),
    13: translate('cards.statusInspected'),
    14: translate('cards.statusVerifiedInspection'),
    16: translate('cards.statusReady'),
    22: translate('cards.statusAppraising'),
    23: translate('cards.statusReview'),
    20: translate('cards.statusAppraised'),
};
const LINE = STATUS_LINE.map((id) => ({ id, label: LINE_LABEL[id] }));
const FORKS = [
    { id: 17, after: 16, tone: 'danger', label: translate('cards.statusExcluded') },
    { id: 19, after: 20, tone: 'muted', label: translate('cards.statusArchived'),
        hint: translate('cards.archiveHint') },
];
const BYPASS = [24, 26, 25];
const OI_STEPS = [26, 25];
function lineOf(rec) {
    if (isMechanism(rec))
        return LINE.filter((s) => MECHANISM_LINE.includes(s.id));
    if (rec.movable && !OI_STEPS.includes(rec.statusId)) {
        return LINE.filter((s) => !OI_STEPS.includes(s.id) && (s.id !== 24 || rec.ml || rec.statusId === 24));
    }
    return rec.ml || BYPASS.includes(rec.statusId) ? LINE : LINE.filter((s) => !BYPASS.includes(s.id));
}
function cardModel(rec) {
    return {
        line: lineOf(rec), forks: FORKS, current: rec.statusId,
        low: BYPASS,
        priorLabel: beforeMechanismInspection(rec) ? cardStatusLabel(rec.statusId, rec.status) : null,
        transitions: isCardReadOnly(rec) ? [] : statusMoves(rec),
        attr: (id) => `data-move-status="${esc(id)}"`,
        tone: statusTone(rec.statusId).tone,
        key: 'lcDrawer',
    };
}
function stepsWord(n) {
    return plural(n, translate('cards.stepsOne'), translate('cards.stepsFew'), translate('cards.stepsMany'));
}
function needHTML(move) {
    return move && !move.allowed && move.blockers && move.blockers?.length
        ? `<span class="lc-need">${esc(move.blockers.join(' '))}</span>`
        : '';
}
function forkHTML(fork, moves, current, m) {
    const move = moves.get(fork.id);
    const ready = move && move.roleAllowed && move.allowed;
    const cls = [`lc-fork-${fork.tone}`, current === fork.id ? 'cur' : '',
        ready ? 'can' : '', move && !ready ? 'blocked' : ''].filter(Boolean).join(' ');
    const tag = ready ? 'button' : 'div';
    const title = ready
        ? translate('cards.moveTo', { status: fork.label })
        : (move && move.blockers?.length
            ? `${fork.label}: ${move.blockers.join(' ')}`
            : (fork.hint || fork.label));
    return `<${tag} class="lc-fork ${cls}" data-lc-point="${esc(fork.id)}"
    ${ready ? m.attr(fork.id) : ''}
    title="${esc(title)}">
    <span class="lc-dot"></span>
    <span class="lc-lbl">${esc(fork.label)}</span>
    ${needHTML(move)}
  </${tag}>`;
}
function currentLabel(id, m) {
    const step = m.line.find((s) => s.id === id) || m.forks.find((f) => f.id === id);
    return step ? step.label : m.priorLabel || '';
}
const COLLAPSE_KEY = 'inside.lifecycle.collapsed';
function collapsed() {
    try {
        return localStorage.getItem(COLLAPSE_KEY) === '1';
    }
    catch {
        return false;
    }
}
const runs = new WeakMap();
const STAGGER_MS = 16;
function followers(root) {
    const list = [root.querySelector('[data-lc-toggle]')];
    for (let n = root.nextElementSibling; n; n = n.nextElementSibling)
        list.push(n);
    return list;
}
function unpin(root, track) {
    root.classList.remove('lc-folding');
    track.style.top = track.style.left = track.style.width = '';
}
function finish(root, track, run) {
    if (runs.get(root) !== run)
        return;
    runs.delete(root);
    clearTimeout(run.timer);
    run.anims.forEach((a) => a.cancel());
    unpin(root, track);
    resync(root);
}
function resync(root) {
    for (let n = root; n; n = n.parentElement) {
        if (typeof n.syncStickyHeadFn === 'function') {
            n.syncStickyHeadFn();
            return;
        }
    }
}
function toggle(root, btn, next) {
    const track = root.querySelector('.lc-track');
    const run = runs.get(root);
    const calm = motionCalm() || !track || typeof track.animate !== 'function';
    const snap = calm ? null : measure(followers(root));
    const live = run ? parseFloat(getComputedStyle(track).opacity) : null;
    if (run) {
        runs.delete(root);
        clearTimeout(run.timer);
        run.anims.forEach((a) => a.cancel());
    }
    const was = next && !calm ? track.getBoundingClientRect() : null;
    const box = next && !calm ? root.getBoundingClientRect() : null;
    unpin(root, track);
    root.classList.toggle('lc-collapsed', next);
    btn.setAttribute('aria-expanded', String(!next));
    btn.title = next ? translate('cards.lifecycleShow') : translate('cards.lifecycleHide');
    try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
    }
    catch { }
    if (calm) {
        resync(root);
        return;
    }
    if (next) {
        root.classList.add('lc-folding');
        track.style.top = `${was.top - box.top}px`;
        track.style.left = `${was.left - box.left}px`;
        track.style.width = `${was.width}px`;
    }
    const timing = { ...panelSpring(), fill: 'forwards' };
    glideFrom(snap, { clip: [root.closest('#content')] });
    const lift = 'translateY(-10px)';
    const anims = [];
    if (next) {
        const o = live != null ? live : 1;
        anims.push(track.animate([{ opacity: o, transform: 'none' }, { opacity: 0, transform: lift, offset: 0.5 }, { opacity: 0, transform: lift }], timing));
    }
    else if (run) {
        anims.push(track.animate([{ opacity: live != null ? live : 0, transform: lift }, { opacity: 1, transform: 'none' }], timing));
    }
    else {
        [...track.children].filter((c) => c.offsetParent).forEach((c, i) => anims.push(c.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { ...timing, delay: i * STAGGER_MS, fill: 'both' })));
    }
    const now = btn.querySelector('.lc-toggle-now');
    if (next && now)
        anims.push(now.animate([{ opacity: 0 }, { opacity: 1 }], timing));
    const current = { anims, timer: 0 };
    runs.set(root, current);
    Promise.all(anims.map((a) => a.finished)).then(() => finish(root, track, current), () => { });
    const tail = Math.max(0, anims.length - 2) * STAGGER_MS;
    current.timer = setTimeout(() => finish(root, track, current), timing.duration + tail + 50);
}
export function bindLifecycle(scope) {
    const host = scope && typeof scope.querySelector === 'function' ? scope : document;
    bindLifecycleDrawer(host);
    host.querySelectorAll('[data-lc]').forEach(bindLifecycleRoot);
}
function bindLifecycleRoot(root) {
    root.querySelectorAll('[data-lc-explain]').forEach((trigger) => {
        const tip = root.querySelector(`[data-lc-reason="${trigger.dataset.lcExplain}"]`);
        const show = () => {
            if (!tip || typeof tip.showPopover !== 'function')
                return;
            tip.showPopover();
            const box = trigger.getBoundingClientRect();
            tip.style.left = `${Math.max(12, Math.min(box.left, innerWidth - tip.offsetWidth - 12))}px`;
            tip.style.top = `${Math.max(12, Math.min(box.bottom + 8, innerHeight - tip.offsetHeight - 12))}px`;
        };
        trigger.onclick = null;
        trigger.onfocus = () => { if (trigger.matches(':focus-visible'))
            show(); };
        trigger.onkeydown = (event) => {
            if (event.key === 'Escape' && tip?.matches(':popover-open')) {
                event.preventDefault();
                event.stopPropagation();
                tip.hidePopover();
            }
        };
        trigger.onpointerenter = (event) => { if (event.pointerType === 'mouse')
            show(); };
        trigger.onpointerleave = () => { if (tip?.matches(':popover-open'))
            tip.hidePopover(); };
        trigger.onblur = () => { if (tip?.matches(':popover-open'))
            tip.hidePopover(); };
    });
    const btn = root.querySelector('[data-lc-toggle]');
    if (!btn)
        return;
    btn.onclick = () => { root.querySelectorAll('.lc-explanation').forEach(tip => { if (tip.matches(':popover-open'))
        tip.hidePopover(); }); toggle(root, btn, !root.classList.contains('lc-collapsed')); };
}
function priorStatusHTML(m) {
    if (!m.priorLabel)
        return '';
    const actions = m.transitions.filter((move) => isPriorStep(move.id) && move.roleAllowed && move.allowed)
        .map((move) => {
        const label = translate(move.isReturn ? 'cards.returnTo' : 'cards.moveTo', { status: LINE_LABEL[move.id] });
        return `<button type="button" class="btn btn-ghost btn-sm" ${m.attr(move.id)}>${esc(label)}</button>`;
    }).join('');
    return `<div class="lc-prior"><span class="lc-mini-now"><span class="lc-mini-mark" aria-hidden="true"></span>${esc(m.priorLabel)}</span>${actions}</div>`;
}
export function lifecycleHTML(rec, { embedded = false, model = null } = {}) {
    const m = model || cardModel(rec);
    const LINE = m.line;
    const FORKS = m.forks;
    const current = m.current;
    const moves = new Map((m.transitions || []).map((t) => [t.id, t]));
    const onFork = FORKS.find((f) => f.id === current) || null;
    const currentIndex = onFork ? -1 : LINE.findIndex((s) => s.id === current);
    const lineIndex = onFork ? LINE.findIndex((s) => s.id === onFork.after) : currentIndex;
    const next = LINE[lineIndex + 1];
    const nextMove = !onFork && next ? moves.get(next.id) : null;
    const reason = (move) => !move.roleAllowed
        ? translate('cards.transitionRoleHint')
        : (move.blockers?.join(' ') || translate('cards.transitionUnavailableHint'));
    const waiting = lineIndex >= 0 && nextMove && !(nextMove.roleAllowed && nextMove.allowed);
    const columns = Math.ceil(LINE.length / 2);
    const waitMarker = waiting ? `<button type="button" class="lc-wait-marker" data-lc-explain="${next.id}" style="--wait-at:${(lineIndex + 1) / LINE.length * 100}%;--wait-col:${lineIndex % columns + 1};--wait-row:${lineIndex >= columns ? 2 : 1}" aria-label="${esc(translate(current === 21 ? 'cards.waitingInspection' : 'cards.transitionUnavailable') + ': ' + reason(nextMove))}"><span class="lc-wait-label">${esc(translate('cards.waitingShort'))}</span><svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 5v5h4"/></svg></button>` : '';
    const cells = LINE.map((step, i) => {
        const done = i < lineIndex;
        const cur = !onFork && i === lineIndex;
        const move = moves.get(step.id);
        const ready = move && move.roleAllowed && move.allowed;
        const explain = !cur && move && !ready;
        const back = ready && !onFork && i < lineIndex;
        const cls = [done ? 'done' : '', cur ? 'cur' : '', ready ? 'can' : '',
            move && !ready ? 'blocked' : '', back ? 'back' : ''].filter(Boolean).join(' ');
        const title = ready
            ? (back ? translate('cards.returnTo', { status: step.label }) : translate('cards.moveTo', { status: step.label }))
            : (move && move.blockers?.length
                ? `${step.label}: ${move.blockers.join(' ')}`
                : step.label);
        const fork = FORKS.filter((f) => f.after === step.id)
            .map((f) => forkHTML(f, moves, current, m)).join('');
        const low = (m.low || []).includes(step.id);
        const rejoin = !low && i > 0 && (m.low || []).includes(LINE[i - 1].id);
        return `<div class="lc-cell${low ? ' lc-low' : ''}${rejoin ? ' lc-rejoin' : ''}">
      <${ready || explain ? 'button' : 'div'} class="lc-step ${cls}" data-lc-point="${esc(step.id)}"
        ${ready ? m.attr(step.id) : ''} ${explain ? `type="button" data-lc-explain="${step.id}" aria-label="${esc(step.label + ': ' + reason(move))}"` : `title="${esc(title)}"`}>
        <span class="lc-dot">${explain && i === lineIndex + 1 ? '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="7" width="8" height="7" rx="2"/><path d="M5.5 7V4.5a2.5 2.5 0 0 1 5 0V7"/></svg>' : ''}</span>
        <span class="lc-lbl">${esc(step.label)}</span>
        ${needHTML(move)}
      </${ready || explain ? 'button' : 'div'}>
      ${explain ? `<div class="lc-explanation" popover="auto" data-lc-reason="${step.id}"><strong>${esc(translate('cards.transitionUnavailable'))}</strong><p>${esc(reason(move))}</p></div>` : ''}
      ${fork}
      ${m.stepExtra ? m.stepExtra(step.id) : ''}
    </div>`;
    });
    const tailAt = lineIndex >= 0 ? lineIndex + 1 : LINE.length;
    const tail = LINE.slice(tailAt);
    const tailReady = tail.some((s) => ((moves.get(s.id) || {}).roleAllowed && (moves.get(s.id) || {}).allowed)
        || FORKS.some((f) => f.after === s.id && (moves.get(f.id) || {}).allowed));
    const more = tail.length
        ? `<details class="lc-more"${tailReady ? ' open' : ''}>
        <summary class="lc-step lc-later">
          <span class="lc-dot"></span>
          <span class="lc-lbl">${esc(translate('cards.furtherSteps', { count: tail.length, unit: stepsWord(tail.length) }))}</span>
          <span class="lc-note">${esc(tail.map((s) => s.label).join(', '))}</span>
        </summary>
      </details>`
        : '';
    const steps = cells.slice(0, tailAt).join('') + more + cells.slice(tailAt).join('');
    const off = !embedded && collapsed();
    return `<div class="lifecycle lc-${esc(m.tone)} ${onFork ? 'off-line' : ''} ${off ? 'lc-collapsed' : ''}"
    data-lc aria-label="${translate('cards.lifecycle')}">
    ${priorStatusHTML(m)}
    <div class="lc-track${waiting ? ' lc-track-waiting' : ''}">
      ${waitMarker}
      ${steps}
    </div>
    ${embedded ? '' : `<button class="lc-toggle" data-lc-toggle type="button"
      aria-expanded="${off ? 'false' : 'true'}"
      title="${off ? translate('cards.lifecycleShow') : translate('cards.lifecycleHide')}">
      <span class="lc-toggle-now">${esc(currentLabel(current, m))}</span>
      <span class="lc-toggle-chev" data-no-glide aria-hidden="true"></span>
    </button>`}
  </div>`;
}
export function lifecycleSummary(rec, model = null) {
    const m = model || cardModel(rec);
    const LINE = m.line;
    const FORKS = m.forks;
    const current = m.current;
    const onFork = FORKS.find((f) => f.id === current) || null;
    const at = onFork ? LINE.findIndex((s) => s.id === onFork.after) : LINE.findIndex((s) => s.id === current);
    const next = !onFork && at >= 0 ? LINE[at + 1] || null : null;
    return {
        total: LINE.length,
        step: at + 1,
        onFork: !!onFork,
        label: currentLabel(current, m),
        next: next ? next.label : null,
        tone: m.tone,
        dots: LINE.map((_, i) => (i < at || (onFork && i === at) ? 'done' : i === at ? 'cur' : 'todo')),
    };
}
const OPEN_KEY = 'inside.lifecycle.open';
function drawerOpen(key = OPEN_KEY) {
    try {
        return localStorage.getItem(key) === '1';
    }
    catch {
        return false;
    }
}
export const lifecycleOpen = (key) => drawerOpen(key);
export function lifecycleScaleHTML(rec, open = drawerOpen(), model = null) {
    const m = model || cardModel(rec);
    const s = lifecycleSummary(rec, m);
    const count = s.step > 0 ? translate('cards.lcStepOf', { n: s.step, total: s.total }) : '';
    const dots = s.dots.map((d) => `<i class="lc-mini-dot ${d}"></i>`).join('');
    const title = [s.label, count, s.next ? `${translate('cards.lcNext')} ${s.next}` : ''].filter(Boolean).join(' · ');
    return `<div class="lc-pop ${esc(m.popClass ?? 'plate-hang plate-hang-end')} lc-${esc(s.tone)}${open ? ' open' : ''}" data-open-key="${esc(m.openKey || OPEN_KEY)}"
    data-lc-record="${esc(m.key)}:${esc(rec?.id ?? rec?.key ?? '')}">
    <button type="button" class="lc-mini" data-lc-expand aria-controls="${esc(m.key)}" aria-expanded="${open}"
      aria-label="${esc(translate('cards.lifecycle') + ': ' + title)}" title="${esc(title)}">
      ${m.caption ? `<span class="lc-mini-cap">${esc(m.caption)}</span>` : ''}
      <span class="lc-mini-now"><span class="lc-mini-mark" aria-hidden="true"></span><span class="lc-mini-lbl">${esc(s.label)}</span></span>
      <span class="lc-mini-dots" aria-hidden="true">${dots}</span>
      ${count ? `<span class="lc-mini-count">${esc(count)}</span>` : ''}
      ${s.next ? `<span class="lc-mini-next">${esc(translate('cards.lcNext'))} <b>${esc(s.next)}</b></span>` : ''}
      <span class="lc-mini-chev" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg></span>
    </button>
    <div class="lc-drawer${open ? ' open' : ''}" id="${esc(m.key)}" data-lc-drawer${open ? '' : ' inert'}>
      <div class="lc-drawer-clip"><div class="lc-drawer-box">
        ${lifecycleHTML(rec, { embedded: true, model: m })}
      </div></div>
    </div>
    <!-- Свернуть — «язычок» по центру нижнего края (владелец 21.09.2026): в
         углу кнопка наезжала на последний шаг и его подсказку -->
    <button type="button" class="lc-fold" data-lc-expand aria-controls="${esc(m.key)}" aria-expanded="${open}"
      aria-label="${esc(translate('cards.lifecycleHide'))}" title="${esc(translate('cards.lifecycleHide'))}">${count ? `<span>${esc(count)}</span>` : ''}<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 15 6-6 6 6"/></svg></button>
  </div>`;
}
export function cardNavHTML(rec, tabs) {
    return `<div class="card-nav plate-row plate-row-end">${tabs}${lifecycleScaleHTML(rec)}</div>`;
}
const drawerRuns = new WeakMap();
function setDrawer(pop, drawer, open) {
    const from = statusProgress(pop);
    const to = Number(open);
    const prev = drawerRuns.get(pop);
    if (prev) {
        cancelAnimationFrame(prev.frame);
        prev.animation.cancel();
        drawerRuns.delete(pop);
    }
    pop.querySelector('.lc-burst')?.remove();
    const hadFocus = pop.contains(document.activeElement);
    pop.classList.toggle('open', open);
    drawer.classList.toggle('open', open);
    drawer.toggleAttribute('inert', !open);
    pop.querySelectorAll('[data-lc-expand]').forEach(b => b.setAttribute('aria-expanded', String(open)));
    try {
        localStorage.setItem(pop.dataset.openKey || OPEN_KEY, open ? '1' : '0');
    }
    catch { }
    const paint = progress => {
        paintStatus(pop, progress);
        resync(drawer);
    };
    const settle = () => {
        paint(to);
        if (open)
            pulseStatus(pop);
        const current = document.activeElement;
        if (hadFocus && (current === document.body || (pop.contains(current) && (!open || current.matches('[data-lc-expand]'))))) {
            pop.querySelector(open ? '.lc-fold' : '.lc-mini')?.focus({ preventScroll: true });
        }
    };
    if (motionCalm() || typeof drawer.animate !== 'function' || from === to) {
        settle();
        return;
    }
    const { duration, easing } = panelSpring();
    const opacity = p => Math.max(0, Math.min(1, (p - .39) / .54));
    const stops = (open ? [.39, .93] : [.93, .39]).filter(p => (p - from) * (p - to) < 0);
    const frames = [from, ...stops, to].map(p => ({ opacity: opacity(p), offset: (p - from) / (to - from) }));
    const animation = drawer.animate(frames, {
        duration: duration * Math.max(.38, Math.sqrt(Math.abs(to - from))), easing, fill: 'both',
    });
    const run = { animation, frame: 0 };
    drawerRuns.set(pop, run);
    const follow = () => {
        if (!pop.isConnected) {
            animation.cancel();
            drawerRuns.delete(pop);
            return;
        }
        const fraction = animation.effect?.getComputedTiming().progress || 0;
        paint(from + (to - from) * fraction);
        run.frame = requestAnimationFrame(follow);
    };
    follow();
    animation.finished.then(() => {
        if (drawerRuns.get(pop) !== run)
            return;
        cancelAnimationFrame(run.frame);
        drawerRuns.delete(pop);
        animation.cancel();
        settle();
    }, () => { });
}
function bindLifecycleDrawer(host) {
    host.querySelectorAll('.lc-pop').forEach(pop => {
        const drawer = pop.querySelector('[data-lc-drawer]');
        if (!drawer)
            return;
        bindStatusPulse(pop);
        const toggle = () => setDrawer(pop, drawer, !pop.classList.contains('open'));
        pop.querySelectorAll('[data-lc-expand]').forEach(btn => { btn.onclick = toggle; });
        drawer.onclick = e => {
            if (!e.target.closest('button, a, details, [popover], input, select, textarea') && pop.classList.contains('open'))
                toggle();
        };
        pop.onkeydown = e => {
            if (e.key !== 'Escape' || e.defaultPrevented || !pop.classList.contains('open'))
                return;
            if (typeof pop.showPopover === 'function' && pop.querySelector('[popover]:popover-open'))
                return;
            e.stopPropagation();
            e.preventDefault();
            setDrawer(pop, drawer, false);
        };
    });
}
