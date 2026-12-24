import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { ZONES, CITIES, TOWNS, ASPECT } from './kgz-map-data.js';
import { startTerrain } from './terrain.js';
const reliefUrl = new URL('./kgz-relief.png', import.meta.url).href;
const STEP_MS = 6000;
function roll(el, value) {
    const text = fmtInt(value);
    if (el.dataset.v === text)
        return;
    el.dataset.v = text;
    el.setAttribute('aria-label', text);
    el.innerHTML = [...text].map((ch) => (/\d/.test(ch) ? `<span class="st-dg"><span>${[...Array(10).keys()].map((d) => `<b>${d}</b>`).join('')}</span></span>` : '<span class="st-dg-gap"></span>')).join('');
    const digits = [...text.replace(/\D/g, '')].map(Number);
    requestAnimationFrame(() => requestAnimationFrame(() => el.querySelectorAll('.st-dg>span').forEach((c, i) => { c.style.transform = `translateY(${-digits[i]}em)`; })));
}
export function openSvodMap({ groups, subs, total, regions, all, outside }, icons) {
    const byName = new Map(regions.map((r) => [r.name, r]));
    const sumKinds = all || regions[0].kinds.map(([n, , tone, items], i) => [n, regions.reduce((a, r) => a + r.kinds[i][1], 0), tone, items.map(([c], j) => [c, regions.reduce((a, r) => a + r.kinds[i][3][j][1], 0)])]);
    const ICON = [icons.estate, icons.structures, icons.vehicle, icons.mechanisms];
    const pins = CITIES.map((c) => `<button type="button" class="st-map-pin" data-r="${esc(c.name)}"><i></i>${esc(c.name)}</button>`).join('');
    const marks = TOWNS.map((c) => `<span class="st-map-town${c.regional ? ' big' : ''}" data-town="${esc(c.region)}"><i></i>${esc(c.name)}</span>`).join('')
        + ZONES.map((z) => `<span class="st-map-zone" data-zone="${esc(z.name)}">${esc(z.name.replace(' область', ''))}</span>`).join('');
    const root = document.createElement('div');
    root.className = 'st-map';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', t('pages.stats.show'));
    root.innerHTML = `<header class="st-map-head">
      <div><b data-n></b><span>${esc(t('pages.stats.svod.groups'))}</span></div>
      <div><b data-n></b><span>${esc(t('pages.stats.svod.subs'))}</span></div>
      </header>
    <div class="st-map-ctl"><button type="button" class="st-map-btn play" data-tour></button><button type="button" class="st-map-btn" data-close aria-label="${esc(t('office.close'))}" title="${esc(t('office.close'))}"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l10 10M13 3 3 13"/></svg></button></div>
    <canvas class="st-map-gl" aria-hidden="true"></canvas><div class="st-map-pins">${marks}${pins}</div>
    <footer class="st-map-card" data-card aria-live="polite"></footer>
    <i class="st-map-prog" data-prog></i>`;
    document.body.appendChild(root);
    root.requestFullscreen?.().catch(() => { });
    const card = root.querySelector('[data-card]');
    const tourBtn = root.querySelector('[data-tour]');
    const prog = root.querySelector('[data-prog]');
    const canvas = root.querySelector('.st-map-gl');
    const pinEls = [...root.querySelectorAll('.st-map-pin')];
    const townEls = [...root.querySelectorAll('[data-town]')];
    const zoneEls = [...root.querySelectorAll('[data-zone]')];
    const labels = [...pinEls.map((el, i) => [el, CITIES[i]]), ...townEls.map((el, i) => [el, TOWNS[i]]), ...zoneEls.map((el, i) => [el, ZONES[i]])];
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const zoneOf = (name) => ZONES.findIndex((z) => z.name === name) + 1;
    const order = [...regions].sort((a, b) => b.value - a.value);
    let at = -1, timer = 0, scene = null, touring = false, hovered = 0;
    function strip(name, value, count, kinds, off = 0) {
        card.innerHTML = `<div class="st-map-in"><div class="st-map-sum"><h2>${esc(name)}</h2><div class="st-map-big" data-roll="${value}"></div><p>${esc(t('pages.stats.svod.subs'))}: ${fmtInt(count)}</p>${off ? `<p>${esc(t('pages.stats.svod.offMap'))}: ${fmtInt(off)}</p>` : ''}</div>
      <ul>${kinds.map(([n, v, tone, items], i) => `<li style="--i:${i};--c:var(${tone})"><header><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${ICON[i]}</svg><span>${esc(n)}</span><b data-roll="${v}"></b></header>
        <dl>${items.map(([c, x]) => `<div><dt title="${esc(c)}">${esc(c)}</dt><dd>${fmtInt(x)}</dd></div>`).join('')}</dl></li>`).join('')}</ul></div>`;
        card.querySelectorAll('[data-roll]').forEach((el) => roll(el, +el.dataset.roll));
    }
    function pick(name) {
        const r = name && byName.get(name);
        pinEls.forEach((z, i) => {
            z.classList.toggle('on', z.dataset.r === name);
            z.classList.toggle('show', z.dataset.r === name || CITIES[i].region === name);
        });
        townEls.forEach((z) => z.classList.toggle('on', z.dataset.town === name));
        zoneEls.forEach((z) => z.classList.toggle('on', z.dataset.zone === name));
        scene?.select(r ? zoneOf(name) : 0);
        const [a, b] = root.querySelectorAll('.st-map-head [data-n]');
        roll(a, r ? r.depts : groups);
        roll(b, r ? r.rows : subs);
        if (r)
            strip(name, r.value, r.rows, r.kinds);
        else
            strip(t('pages.stats.svod.total'), total, subs, sumKinds, outside);
    }
    const PLAY = '<svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
    const PAUSE = '<svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M3.5 2.5h3.2v11H3.5zM9.3 2.5h3.2v11H9.3z"/></svg>';
    function setTour(on) {
        touring = on;
        clearTimeout(timer);
        const label = t(on ? 'pages.stats.svod.tourStop' : 'pages.stats.svod.tour');
        tourBtn.innerHTML = on ? PAUSE : PLAY;
        tourBtn.title = label;
        tourBtn.setAttribute('aria-label', label);
        prog.getAnimations().forEach((a) => a.cancel());
        if (on)
            step();
    }
    function step() {
        at += 1;
        if (at >= order.length) {
            at = -1;
            setTour(false);
            pick(null);
            return;
        }
        pick(order[at].name);
        prog.getAnimations().forEach((a) => a.cancel());
        prog.animate([{ width: '0' }, { width: '100%' }], { duration: STEP_MS, easing: 'linear' });
        timer = setTimeout(step, STEP_MS);
    }
    tourBtn.onclick = () => setTour(!touring);
    root.querySelector('[data-close]').onclick = () => close();
    root.addEventListener('pointermove', (e) => {
        if (touring)
            return;
        const pin = e.target.closest('.st-map-pin');
        const over = pin || e.target.closest('.st-map-card, .st-map-head');
        const id = over ? 0 : scene?.pick(e.clientX, e.clientY) || 0;
        const key = pin ? pin.dataset.r : id;
        if (key === hovered)
            return;
        hovered = key;
        pick(pin ? pin.dataset.r : id ? ZONES[id - 1].name : null);
    });
    const img = new Image();
    img.onload = () => {
        scene = startTerrain(canvas, img, ASPECT, {
            calm,
            onFrame: (project) => labels.forEach(([el, c]) => {
                const p = project(c.x, c.y);
                if (p)
                    el.style.transform = `translate(${p[0]}px,${p[1]}px)`;
            }),
        });
    };
    img.src = reliefUrl;
    function close() {
        clearTimeout(timer);
        scene?.stop();
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('fullscreenchange', onFs);
        if (document.fullscreenElement)
            document.exitFullscreen?.().catch(() => { });
        root.remove();
    }
    function onFs() { if (!document.fullscreenElement && root.isConnected && root.dataset.fs)
        close();
    else if (document.fullscreenElement)
        root.dataset.fs = '1'; }
    function onKey(e) {
        if (e.key === 'Escape')
            close();
        if (e.key === ' ') {
            e.preventDefault();
            setTour(!touring);
        }
        if (e.key === 'ArrowRight' && touring) {
            clearTimeout(timer);
            step();
        }
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    setTour(false);
    pick(null);
}
