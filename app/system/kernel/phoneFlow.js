import { t } from '../localization/index.js';
import { openMapApp } from './mapApp.js';
import { esc } from './dom.js';
import { openModal, actionSheet } from './dialog.js';
import { motionCalm } from './motion.js';
import { cardStatusLabel, statusTone } from './chip.js';
import { STATUS_LINE, STATUS_FORKS, beforeMechanismInspection, stageOf, statusLine, statusMoves } from './statusStage.js';
import { toast } from './toast.js';
const CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
const name = (id, rec) => cardStatusLabel(id, (rec.transitions || []).find((m) => m.id === id)?.name || '');
export function openFlow({ rec, press, checks = [] }) {
    const ml = !!rec.ml?.level;
    const line = statusLine(rec.statusId, ml, rec);
    const st = stageOf(rec.statusId, ml, rec);
    const at = st ? st.at : -1;
    const transitions = statusMoves(rec);
    const moves = new Map(transitions.map((m) => [m.id, m]));
    const ok = (m) => m && m.roleAllowed && m.allowed;
    const stepHTML = (id, i) => {
        const move = moves.get(id);
        const cur = i === at && !(st && st.fork);
        const done = i < at || (st && st.fork === 19);
        const forward = !done && !cur && move && !move.isReturn;
        const tone = statusTone(id).tone;
        let cls = done ? 'done' : cur ? 'cur' : forward && ok(move) ? 'next' : 'lock';
        let sub = cur ? t('mobile.flow.now') : '';
        let act = '';
        if (forward && ok(move))
            act = `<button type="button" class="btn btn-sm pflow-go" data-flow-go="${id}">${esc(t('mobile.flow.move'))}</button>`;
        else if (!done && !cur && move && !move.roleAllowed)
            sub = t('cards.transitionRoleHint');
        else if (!done && !cur && move && move.blockers && move.blockers.length)
            sub = move.blockers.join(' ');
        const fork = Object.entries(STATUS_FORKS).filter(([fid, after]) => after === id && Number(fid) !== 19).map(([fid]) => {
            const fm = moves.get(Number(fid));
            const here = rec.statusId === Number(fid);
            return `<li class="pflow-step fork${here ? ' cur' : ''}" data-tone="rose"><span class="pflow-nd"></span>
        <span class="pflow-tx"><b>${esc(name(Number(fid), rec))}</b><small>${esc(here ? t('mobile.flow.now') : t('mobile.flow.branch'))}</small></span>
        ${ok(fm) ? `<button type="button" class="btn btn-sm" data-flow-go="${fid}">${esc(t('mobile.flow.choose'))}</button>` : ''}</li>`;
        }).join('');
        return `<li class="pflow-step ${cls}" data-tone="${esc(tone)}"><span class="pflow-nd">${done ? CHECK : cls === 'lock' ? LOCK : ''}</span>
      <span class="pflow-tx"><b>${esc(name(id, rec))}</b>${sub ? `<small class="${cls === 'lock' ? 'warn' : ''}">${esc(sub)}</small>` : ''}</span>${act}</li>${fork}`;
    };
    const backs = transitions.filter((m) => m.isReturn && ok(m));
    const forward = transitions.filter((m) => !m.isReturn);
    const isFork = (id) => Object.prototype.hasOwnProperty.call(STATUS_FORKS, id);
    const order = beforeMechanismInspection(rec) ? STATUS_LINE : line;
    const position = order === line ? at : order.indexOf(rec.statusId);
    const nextOnLine = forward.filter((m) => !isFork(m.id) && order.indexOf(m.id) > position)
        .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))[0];
    const ahead = [...(nextOnLine ? [nextOnLine] : []), ...forward.filter((m) => isFork(m.id))];
    const jumps = forward.filter((m) => !ahead.includes(m)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const segs = line.map((id, i) => `<i class="${i < at ? 'on' : ''}${i === at ? ' cur' : ''}"></i>`).join('');
    const main = nextOnLine && ok(nextOnLine) ? nextOnLine : null;
    const mainChecks = main ? [...checks, ...(main.blockers || []).map((b) => ({ ok: false, label: b }))] : [];
    const lockedNext = nextOnLine && !ok(nextOnLine) ? nextOnLine : null;
    const ARROW = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
    const row = ({ go, ic, tone, title, sub, red, disabled, attr = '' }) => `<button type="button" class="pfl-row${red ? ' red' : ''}" ${go != null && !disabled ? `data-flow-go="${go}"` : ''} ${disabled ? 'disabled' : ''} ${attr}>
      <span class="pfl-ic" data-tone="${esc(tone || 'slate')}" aria-hidden="true">${ic}</span>
      <span class="pfl-tx"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${disabled ? '' : `<span class="pfl-ch">${ARROW}</span>`}</button>`;
    const others = [
        ...backs.map((m) => row({ go: m.id, ic: '↩', tone: 'slate', title: t('mobile.flow.backTo', { status: name(m.id, rec) }), sub: t('mobile.flow.backHint') })),
        ...ahead.filter((m) => m !== nextOnLine).map((m) => (ok(m)
            ? row({ go: m.id, ic: '⊘', tone: 'rose', red: true, title: name(m.id, rec), sub: t('mobile.flow.branch') })
            : row({ ic: LOCK, title: name(m.id, rec), sub: !m.roleAllowed ? t('cards.transitionRoleHint') : (m.blockers || []).join(' '), disabled: true }))),
        ...(jumps.length ? [row({ ic: '⤳', tone: 'slate', title: t('mobile.flow.jumpTitle'), sub: t('mobile.flow.jumpN', { n: jumps.length }), attr: 'data-pfl-open="path"' })] : []),
    ];
    const html = `<div class="modal-head pfl-head">
      <button type="button" class="pfl-x" data-pfl-back hidden aria-label="${esc(t('cards.back'))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg></button>
      <b data-pfl-title>${esc(t('mobile.flow.title'))}</b>
      <button type="button" class="pfl-x" data-modal-cancel aria-label="${esc(t('common.close'))}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    </div>
    <div class="modal-body pflow-body" data-pfl-view="main">
      <div class="pfl-now" data-tone="${esc(statusTone(rec.statusId).tone)}">
        <small>${esc(t('mobile.flow.nowLabel'))}</small>
        <b>${esc(cardStatusLabel(rec.statusId, rec.status))}</b>
        <span class="pfl-segs" aria-hidden="true">${segs}</span>
        <button type="button" class="pfl-stage" data-pfl-open="path">${st ? esc(t('mobile.stage', { at: st.at + 1, of: st.of })) + ' · ' : ''}${esc(t('mobile.flow.allSteps'))} ${ARROW}</button>
      </div>
      ${rec.returnReason ? `<div class="pc-note pc-note-return"><b>${esc(t('cards.returned'))}</b><span>${esc(rec.returnReason)}</span></div>` : ''}
      ${main ? `${mainChecks.length ? `<h4 class="pfl-h">${esc(t('mobile.flow.readyFor', { status: name(main.id, rec), ok: mainChecks.filter((r) => r.ok).length, n: mainChecks.length }))}</h4>
        <ul class="pfl-chk2">${mainChecks.map((r) => `<li class="${r.ok ? 'ok' : 'no'}"><i aria-hidden="true">${r.ok ? '✓' : '!'}</i><b>${esc(r.label)}</b>${r.sub ? `<span>${esc(r.sub)}</span>` : ''}</li>`).join('')}</ul>` : ''}
        <div class="${mainChecks.some((r) => !r.ok) ? 'pfl-warn' : ''}">${sliderHTML(t('mobile.flow.slideTo', { status: name(main.id, rec) }))}</div>`
        : lockedNext ? `<div class="pfl-locked">${LOCK}<span><b>${esc(name(lockedNext.id, rec))}</b><small>${esc(!lockedNext.roleAllowed ? t('cards.transitionRoleHint') : (lockedNext.blockers || []).join(' '))}</small></span></div>`
            : `<p class="pflow-foot">${esc(t('mobile.flow.noAhead'))}</p>`}
      ${others.length ? `<h4 class="pfl-h">${esc(t('mobile.flow.other'))}</h4><div class="pfl-list">${others.join('')}</div>` : ''}
    </div>
    <div class="modal-body pflow-body" data-pfl-view="path" hidden>
      <ol class="pflow-line">${line.map(stepHTML).join('')}</ol>
      ${jumps.length ? `<h4 class="pfl-h">${esc(t('mobile.flow.jumpTitle'))}</h4><div class="pfl-list">${jumps.map((m) => (ok(m)
        ? row({ go: m.id, ic: '⤳', tone: statusTone(m.id).tone, title: name(m.id, rec) })
        : row({ ic: LOCK, title: name(m.id, rec), sub: !m.roleAllowed ? t('cards.transitionRoleHint') : (m.blockers || []).join(' '), disabled: true }))).join('')}</div>` : ''}
    </div>`;
    openModal(html, {
        history: true, drag: true,
        dismiss: (close) => close(),
        onMount(back, close) {
            back.querySelector('.modal').classList.add('modal-sheet', 'pflow');
            back.querySelector('[data-modal-cancel]').onclick = () => close();
            const show = (view) => {
                back.querySelectorAll('[data-pfl-view]').forEach((v) => { v.hidden = v.dataset.pflView !== view; });
                back.querySelector('[data-pfl-back]').hidden = view === 'main';
                back.querySelector('[data-pfl-title]').textContent = t(view === 'main' ? 'mobile.flow.title' : 'mobile.flow.allSteps');
            };
            back.querySelectorAll('[data-pfl-open]').forEach((b) => { b.onclick = () => show(b.dataset.pflOpen); });
            back.querySelector('[data-pfl-back]').onclick = () => show('main');
            const track = back.querySelector('[data-pfl-view="main"] .pslide-track');
            if (track && main) {
                bindSlider(track, () => close(() => {
                    press(main.id);
                    celebrate({ status: name(main.id, rec), at: line.indexOf(main.id), of: line.length });
                }));
            }
            back.querySelectorAll('[data-flow-go]').forEach((b) => {
                b.onclick = async () => {
                    const id = Number(b.dataset.flowGo);
                    const move = moves.get(id);
                    await new Promise((done) => close(done));
                    if (!move.isReturn) {
                        const yes = await slideConfirm({ rec, id, move, checks, at, of: line.includes(id) ? line.length : 0 });
                        if (!yes)
                            return;
                    }
                    press(id);
                    if (!move.isReturn)
                        celebrate({ status: name(id, rec), at: line.indexOf(id), of: line.length });
                };
            });
        },
    });
}
export async function openMap(rec) {
    const g = rec.gps && Number.isFinite(Number(rec.gps.lat)) && Number.isFinite(Number(rec.gps.lon)) ? rec.gps : null;
    const where = g ? `${g.lat},${g.lon}` : [rec.address || rec.title, rec.city].filter(Boolean).join(', ');
    if (!where) {
        toast(t('mobile.map.nowhere'), 'warn');
        return;
    }
    const q = encodeURIComponent(where);
    const links = {
        apple: g ? `https://maps.apple.com/?daddr=${q}` : `https://maps.apple.com/?q=${q}`,
        google: `https://www.google.com/maps/dir/?api=1&destination=${q}`,
        gis: g ? `https://2gis.kg/routeSearch/rsType/car/to/${g.lon},${g.lat}` : `https://2gis.kg/search/${q}`,
        yandex: g ? `https://yandex.ru/maps/?rtext=~${q}&rtt=auto` : `https://yandex.ru/maps/?text=${q}`,
    };
    const ll = g ? `${g.lat},${g.lon}` : '';
    const apps = {
        apple: g ? `maps://?daddr=${ll}&dirflg=d` : `maps://?q=${q}`,
        google: g ? `comgooglemaps://?daddr=${ll}&directionsmode=driving` : `comgooglemaps://?q=${q}`,
        gis: g ? `dgis://2gis.ru/routeSearch/rsType/car/to/${g.lon},${g.lat}` : `dgis://2gis.ru/search/${q}`,
        yandex: g ? `yandexmaps://maps.yandex.ru/?rtext=~${ll}&rtt=auto` : `yandexmaps://maps.yandex.ru/?text=${q}`,
    };
    const key = await actionSheet({
        title: g ? t('mobile.map.titleGps', { gps: `${Number(g.lat).toFixed(5)}, ${Number(g.lon).toFixed(5)}` }) : t('mobile.map.titleAddress'),
        actions: [
            { key: 'apple', label: t('mobile.map.apple') },
            { key: 'google', label: t('mobile.map.google') },
            { key: 'gis', label: '2ГИС' },
            { key: 'yandex', label: t('mobile.map.yandex') },
            ...(g ? [{ divider: true }, { key: 'copy', label: t('mobile.map.copy') }] : []),
        ],
    });
    if (!key)
        return;
    if (key === 'copy') {
        try {
            await navigator.clipboard.writeText(`${g.lat}, ${g.lon}`);
            toast(t('mobile.map.copied'), 'ok');
        }
        catch { }
        return;
    }
    openMapApp(apps[key], links[key]);
}
export function bindSlider(track, done) {
    const knob = track.querySelector('.pslide-knob');
    let x0 = 0;
    let x = 0;
    let drag = false;
    let fired = false;
    const max = () => track.clientWidth - knob.offsetWidth - 8;
    const put = (v) => {
        x = Math.max(0, Math.min(max(), v));
        const k = max() ? x / max() : 0;
        knob.style.transform = `translateX(${x}px)`;
        track.style.setProperty('--k', String(k));
        track.setAttribute('aria-valuenow', String(Math.round(k * 100)));
        track.classList.toggle('near', k > 0.85);
    };
    const fire = () => { if (fired)
        return; fired = true; done(); };
    knob.addEventListener('pointerdown', (e) => { drag = true; x0 = e.clientX - x; knob.setPointerCapture(e.pointerId); knob.style.transition = 'none'; });
    knob.addEventListener('pointermove', (e) => { if (drag)
        put(e.clientX - x0); });
    const up = () => {
        if (!drag)
            return;
        drag = false;
        knob.style.transition = '';
        if (x >= max() * 0.92) {
            put(max());
            navigator.vibrate?.(10);
            setTimeout(fire, motionCalm() ? 0 : 160);
        }
        else
            put(0);
    };
    knob.addEventListener('pointerup', up);
    knob.addEventListener('pointercancel', () => { drag = false; knob.style.transition = ''; put(0); });
    track.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'End') {
            put(max());
            fire();
        }
    });
}
export const sliderHTML = (label) => `<div class="pslide-track" role="slider" tabindex="0" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
    <span class="pslide-fill"></span><span class="pslide-text">${esc(label)}</span>
    <span class="pslide-knob"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
  </div>`;
function slideConfirm({ rec, id, move, checks, at, of }) {
    return new Promise((resolve) => {
        const warn = (move.blockers || []).map((b) => ({ ok: false, label: b }));
        const rows = [...checks, ...warn];
        const dots = Array.from({ length: of }, (_, i) => `<i class="${i < at + 1 ? 'on' : ''}${i === at + 1 ? ' next' : ''}"></i>`).join('');
        const html = `<div class="pslide-body">
      <div class="pslide-grab" aria-hidden="true"></div>
      <div class="pslide-ft"><span class="pslide-pill" data-tone="${esc(statusTone(rec.statusId).tone)}">${esc(cardStatusLabel(rec.statusId, rec.status))}</span>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        <span class="pslide-pill to" data-tone="${esc(statusTone(id).tone)}">${esc(name(id, rec))}</span></div>
      <div class="pslide-line" aria-hidden="true">${dots}</div>
      ${rows.length ? `<h4 class="pslide-h">${esc(t('mobile.flow.ready'))}</h4><ul class="pslide-list">${rows.map((r) => `<li class="${r.ok ? 'ok' : 'no'}"><span class="pslide-dot" aria-hidden="true">${r.ok ? CHECK : '!'}</span><span><b>${esc(r.label)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></li>`).join('')}</ul>` : ''}
      <div class="pslide-track" role="slider" tabindex="0" aria-label="${esc(t('mobile.flow.slide'))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <span class="pslide-fill"></span><span class="pslide-text">${esc(t('mobile.flow.slide'))}</span>
        <span class="pslide-knob"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
      </div>
      <button type="button" class="pslide-cancel" data-modal-cancel>${esc(t('common.close'))}</button>
    </div>`;
        let done = false;
        openModal(html, {
            dismiss: (close) => { close(); if (!done) {
                done = true;
                resolve(false);
            } },
            onMount(back, close) {
                back.querySelector('.modal').classList.add('modal-sheet', 'pslide');
                const finish = (yes) => { if (done)
                    return; done = true; close(); resolve(yes); };
                back.querySelector('[data-modal-cancel]').onclick = () => finish(false);
                bindSlider(back.querySelector('.pslide-track'), () => finish(true));
            },
        });
    });
}
function celebrate({ status, at, of }) {
    if (at < 0)
        return;
    const t0 = Date.now();
    const tick = () => {
        const pill = document.querySelector('.mshell [data-pc-flow]');
        if (pill && pill.textContent.includes(status)) {
            show();
            return;
        }
        if (Date.now() - t0 < 8000)
            setTimeout(tick, 120);
    };
    const show = () => {
        const el = document.createElement('div');
        el.className = 'pdone';
        el.setAttribute('role', 'status');
        el.innerHTML = `<div class="pdone-card"><span class="pdone-burst"><i>${CHECK.replace(/width="14" height="14"/, 'width="34" height="34"')}</i></span>
      <b>${esc(status)}</b><small>${esc(t('mobile.stage', { at: at + 1, of }))}</small>
      <span class="pslide-line">${Array.from({ length: of }, (_, i) => `<i class="${i <= at ? 'on' : ''}${i === at ? ' cur' : ''}"></i>`).join('')}</span></div>`;
        document.body.append(el);
        requestAnimationFrame(() => el.classList.add('on'));
        setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 400); }, motionCalm() ? 900 : 1500);
        el.addEventListener('click', () => el.remove());
    };
    tick();
}
