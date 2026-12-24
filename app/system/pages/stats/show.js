import { t, getFormatLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { startScene } from './scene.js';
const SLIDE_MS = 8000;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function spring(from, to, onUpdate, response = 0.9) {
    if (reduced()) {
        onUpdate(to);
        return () => { };
    }
    const w = (2 * Math.PI) / response, t0 = performance.now();
    let id = 0;
    const step = (now) => {
        const s = (now - t0) / 1000, k = 1 - (1 + w * s) * Math.exp(-w * s);
        onUpdate(from + (to - from) * k);
        if (k < 0.9995)
            id = requestAnimationFrame(step);
        else
            onUpdate(to);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
}
function slides(s, tabLabel) {
    const k = s.kinds;
    const total = k.estate.total + k.vehicle.total + k.mechanisms.total;
    const sum = s.months.map((_, i) => k.estate.months[i] + k.vehicle.months[i] + k.mechanisms.months[i]);
    const p = s.progress;
    const list = [
        { key: 'overview', label: t('pages.stats.onRecord'), value: total, unit: t('pages.stats.objects'), week: k.estate.week + k.vehicle.week + k.mechanisms.week, trend: sum,
            rings: [[t('pages.stats.filled'), p.cards ? p.filled / p.cards : 0, '--tone-rose'], [t('pages.stats.inspected'), p.cards ? p.inspected / p.cards : 0, '--tone-green'],
                [t('pages.stats.collected'), s.institutions.cod_nodes ? p.collected / s.institutions.cod_nodes : 0, '--tone-teal']] },
        { key: 'estate', label: tabLabel('estate'), value: k.estate.total, unit: t('pages.stats.objects'), week: k.estate.week, trend: k.estate.months },
        { key: 'vehicle', label: tabLabel('vehicle'), value: k.vehicle.total, unit: t('pages.stats.units'), week: k.vehicle.week, trend: k.vehicle.months },
        { key: 'mechanisms', label: tabLabel('mechanisms'), value: k.mechanisms.total, unit: t('pages.stats.units'), week: k.mechanisms.week, trend: k.mechanisms.months },
        { key: 'institutions', label: tabLabel('institutions'), value: s.institutions.total, unit: '', trend: s.inventories.institution_months,
            facts: [[t('pages.stats.tops'), s.institutions.tops], [t('pages.stats.subs'), s.institutions.subs], [t('pages.stats.withInventories'), s.institutions.with_inventories]], note: '' },
        { key: 'docs', label: tabLabel('docs'), value: s.documents.total, unit: '', week: s.documents.week, trend: s.documents.months,
            facts: [[t('pages.stats.techPassports'), s.documents.tech_passports], [t('pages.stats.stateActs'), s.documents.state_acts], [t('pages.stats.files'), s.files.total]],
            note: t('pages.stats.showFiles', { n: fmtInt(s.files.total) }) },
        { key: 'inventories', label: tabLabel('inventories'), value: s.inventories.units, unit: t('pages.stats.positions.unit'), trend: s.inventories.months,
            facts: [[t('pages.stats.withInventories'), s.inventories.institutions], [t('pages.stats.invQty'), s.inventories.qty], [t('pages.stats.invDocs'), s.inventories.documents]] },
    ];
    return list;
}
const ICON_OF = { overview: 'estate' };
const TONE_OF = { overview: '--tone-blue' };
export function openShow(data, { tabLabel, icons, tones, list = slides(data, tabLabel) }) {
    const root = document.createElement('div');
    root.className = 'st-show paused';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', t('pages.stats.show'));
    root.innerHTML = `<div class="st-show-aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="st-show-grain" aria-hidden="true"></div>
    <header class="st-show-top"><span class="st-show-brand">Estate · ${esc(t('shell.stats'))}</span><span class="st-show-right"><span class="st-show-count" data-count></span><span class="st-show-clock" data-clock></span>
      <button type="button" class="st-show-x" data-show-close aria-label="${esc(t('pages.stats.showExit'))}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg><span>${esc(t('pages.stats.showExit'))}</span></button></span></header>
    <main class="st-show-stage" data-stage><canvas class="st-show-scene" aria-hidden="true"></canvas></main>
    <footer class="st-show-foot"><div class="st-show-prog">${list.map(() => '<i><b></b></i>').join('')}</div>
      <div class="st-show-ctl"><span class="st-show-hint">${esc(t('pages.stats.showHint'))}</span>
        <button type="button" data-go="-1" aria-label="${esc(t('pages.stats.showPrev'))}">‹</button>
        <button type="button" data-play aria-label="${esc(t('pages.stats.showPlay'))}">▶</button>
        <button type="button" data-go="1" aria-label="${esc(t('pages.stats.showNext'))}">›</button></div></footer>`;
    document.body.appendChild(root);
    root.requestFullscreen?.().catch(() => { });
    const tone = (v) => getComputedStyle(root).getPropertyValue(v).trim() || '#3b8ed0';
    const stage = root.querySelector('[data-stage]');
    const bars = [...root.querySelectorAll('.st-show-prog b')];
    const sceneEl = root.querySelector('.st-show-scene');
    const scene = startScene(sceneEl, () => getComputedStyle(root).getPropertyValue('--show-accent').trim(), data, t);
    if (list.every((sl) => sl.plain))
        sceneEl.hidden = true;
    let idx = -1, timer = 0, stops = [], idle = 0, paused = true;
    const counter = root.querySelector('[data-count]');
    const clock = root.querySelector('[data-clock]');
    const tick = () => { clock.textContent = new Date().toLocaleString(getFormatLocale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); };
    tick();
    const clockId = setInterval(tick, 15000);
    function trendSVG(cum, col) {
        if (!cum || !cum.length)
            return '';
        const W = 1000, H = 160, n = cum.length, max = Math.max(1, ...cum);
        const d = cum.map((v, i) => `${i ? 'L' : 'M'}${((i * W) / (n - 1)).toFixed(1)},${(H - 8 - (v / max) * (H - 24)).toFixed(1)}`).join('');
        return `<svg class="st-show-trend" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="st-sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".45"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      <path d="${d}L${W},${H}L0,${H}Z" fill="url(#st-sg)" class="st-show-fill"/>
      <path d="${d}" fill="none" stroke="${col}" stroke-width="3" vector-effect="non-scaling-stroke" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1" class="st-show-line"/></svg>`;
    }
    function ringsSVG(rings, single) {
        const items = single != null ? [[null, single, '--tone-green']] : rings;
        const S = 260, c = S / 2;
        return `<svg class="st-show-rings" viewBox="0 0 ${S} ${S}" aria-hidden="true">${items.map(([, v, col], i) => {
            const R = 110 - i * 30, C = 2 * Math.PI * R;
            return `<circle r="${R}" cx="${c}" cy="${c}" fill="none" stroke="${tone(col)}" stroke-opacity=".16" stroke-width="22"/>
        <circle r="${R}" cx="${c}" cy="${c}" fill="none" stroke="${tone(col)}" stroke-width="22" stroke-linecap="round" stroke-dasharray="0 ${C}" data-len="${C * Math.min(1, v)}" data-c="${C}" transform="rotate(-90 ${c} ${c})"/>`;
        }).join('')}</svg>`;
    }
    function kindsHTML(kinds) {
        return `<div class="st-show-kinds">${kinds.map(([n, v, c, key, items], i) => `<div style="--i:${i};--c:${tone(c)};--w:100%"><span><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${icons[key] || ''}</svg>${esc(n)}</span><b>${fmtInt(v)}</b>
      ${items.length > 1 ? `<dl>${items.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${fmtInt(x)}</dd></div>`).join('')}</dl>` : ''}<i></i></div>`).join('')}</div>`;
    }
    function leadersHTML(rows) {
        return `<div class="st-show-kinds st-show-leaders">${rows.map((r, i) => `<div style="--i:${i};--c:${tone(r.tone)};--w:100%"><span>${esc(r.title)}</span>
      <em>${esc(r.region)}</em><b>${fmtInt(r.value)}</b><i></i></div>`).join('')}</div>`;
    }
    function histHTML({ series, rows }) {
        const nice = (v) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, v))); return Math.ceil(v / p) * p; };
        const panel = ([n, c], j) => {
            const vals = rows.map((r) => r.values[j]);
            const top = nice(Math.max(1, ...vals));
            const sum = vals.reduce((a, v) => a + v, 0);
            return `<div class="st-hist-panel" style="--c:${tone(c)}"><header><i></i><span>${esc(n)}</span><b>${fmtInt(sum)}</b></header>
        <div class="st-hist-plot"><div class="st-hist-grid"><span data-v="${fmtInt(top)}"></span><span data-v="${fmtInt(top / 2)}"></span><span data-v="0"></span></div>
        ${vals.map((v, k) => `<div class="st-hist-bar" style="--h:${(v / top) * 100}%;--i:${k}" title="${esc(rows[k].name)}: ${fmtInt(v)}"><b>${v ? fmtInt(v) : '—'}</b><i></i></div>`).join('')}</div></div>`;
        };
        return `<div class="st-hist">${series.map(panel).join('')}<div class="st-hist-x">${rows.map((r) => `<span>${esc(r.name.replace(' область', ''))}</span>`).join('')}</div></div>`;
    }
    function tableHTML({ heads, rows }) {
        const top = heads.map((_, i) => Math.max(1, ...rows.map((r) => r.kinds[i][1])));
        return `<table class="st-show-table"><thead><tr><th></th>${heads.map(([n, c]) => `<th style="color:${tone(c)}">${esc(n)}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r, k) => `<tr style="--i:${k}"><th scope="row">${esc(r.name)}</th>${r.kinds.map(([, v, c], i) => `<td>${fmtInt(v)}<i style="width:${Math.max(2, (v / top[i]) * 100)}%;background:${tone(c)}"></i></td>`).join('')}<td class="all">${fmtInt(r.value)}</td></tr>`).join('')}</tbody>
      <tfoot><tr style="--n:${rows.length}"><th scope="row">${esc(t('pages.stats.svod.total'))}</th>${heads.map((_, i) => `<td>${fmtInt(rows.reduce((a, r) => a + r.kinds[i][1], 0))}</td>`).join('')}<td class="all">${fmtInt(rows.reduce((a, r) => a + r.value, 0))}</td></tr></tfoot></table>`;
    }
    function roll(el, value) {
        const text = fmtInt(value);
        el.innerHTML = [...text].map((ch) => (/\d/.test(ch) ? `<span class="st-roll"><span>${[...Array(10).keys()].map((d) => `<b>${d}</b>`).join('')}</span></span>` : '<span class="st-roll-gap"></span>')).join('');
        const digits = [...text.replace(/\D/g, '')].map(Number);
        [...el.querySelectorAll('.st-roll>span')].forEach((col, i) => {
            const id = setTimeout(() => stops.push(spring(0, digits[i], (v) => {
                col.style.transform = `translateY(${-v}em)`;
                const b = Math.min(4, Math.abs(digits[i] - v) * 1.2);
                col.style.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : '';
            }, 1.1)), 120 + i * 90);
            stops.push(() => clearTimeout(id));
        });
    }
    function show(next) {
        stops.forEach((s) => s());
        stops = [];
        clearTimeout(timer);
        const dir = next < idx ? -1 : 1;
        idx = (next + list.length) % list.length;
        counter.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}`;
        const sl = list[idx];
        const col = tone(sl.tone || tones[sl.key] || TONE_OF[sl.key] || '--tone-blue');
        root.style.setProperty('--show-accent', col);
        const off = !!(sl.rings || sl.ringOf != null || sl.plain);
        if (!off)
            scene.setMode(sl.scene || sl.key);
        sceneEl.classList.toggle('off', off);
        stage.querySelectorAll('.st-show-slide').forEach((old) => {
            if (!reduced())
                old.animate([{ opacity: 1, filter: 'blur(0)', transform: 'none' }, { opacity: 0, filter: 'blur(14px)', transform: `translateX(${-5 * dir}vw) scale(.97)` }], { duration: 420, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
            setTimeout(() => old.remove(), reduced() ? 0 : 400);
        });
        const icon = icons[ICON_OF[sl.key] || sl.key] || '';
        const slide = document.createElement('section');
        slide.className = `st-show-slide${sl.intro ? ' st-show-intro' : ''}${sl.table || sl.hist ? ' st-show-tbl' : ''}`;
        slide.innerHTML = `<div class="st-show-main">
        <div class="st-show-label"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${icon}</svg>${esc(sl.label)}</div>
        ${sl.noNum ? '' : `<div class="st-show-num" style="--digits:${fmtInt(sl.value).length}"><span data-roll></span>${sl.unit ? `<span class="st-show-unit">${esc(sl.unit)}</span>` : ''}</div>`}
        <div class="st-show-meta">${sl.note ? `<span>${esc(sl.note)}</span>` : ''}</div>
        ${sl.facts ? `<div class="st-show-facts">${sl.facts.map(([n, v]) => `<div><b>${fmtInt(v)}</b><span>${esc(n)}</span></div>`).join('')}</div>` : ''}
      </div>${sl.kinds ? kindsHTML(sl.kinds) : ''}${sl.leaders ? leadersHTML(sl.leaders) : ''}${sl.table ? tableHTML(sl.table) : ''}${sl.hist ? histHTML(sl.hist) : ''}${sl.rings || sl.ringOf != null ? `<div class="st-show-side">${ringsSVG(sl.rings, sl.ringOf)}${sl.rings ? `<div class="st-show-ringleg">${sl.rings.map(([n, v, c]) => `<div><span style="color:${tone(c)}">${esc(n)}</span><b>${Math.round(v * 100)}%</b></div>`).join('')}</div>` : `<div class="st-show-ringleg"><div><b>${Math.round(sl.ringOf * 100)}%</b></div></div>`}</div>` : ''}
      ${trendSVG(sl.trend, col)}`;
        stage.appendChild(slide);
        if (!reduced())
            slide.animate([{ opacity: 0, filter: 'blur(18px)', transform: `translateX(${7 * dir}vw) scale(1.02)` }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 700, easing: getComputedStyle(root).getPropertyValue('--spring-ui').trim() || 'ease-out', delay: 120, fill: 'backwards' });
        if (!sl.noNum)
            roll(slide.querySelector('[data-roll]'), sl.value);
        const line = slide.querySelector('.st-show-line');
        if (line)
            stops.push(spring(1, 0, (x) => { line.style.strokeDashoffset = x; }, 2.2));
        slide.querySelectorAll('[data-len]').forEach((r, i) => {
            const id = setTimeout(() => stops.push(spring(0, Number(r.dataset.len), (x) => r.setAttribute('stroke-dasharray', `${x} ${r.dataset.c}`), 1.6)), 300 + i * 160);
            stops.push(() => clearTimeout(id));
        });
        bars.forEach((b, i) => {
            b.getAnimations().forEach((a) => a.cancel());
            b.style.width = i < idx ? '100%' : '0';
            if (i === idx && !paused)
                b.animate([{ width: '0' }, { width: '100%' }], { duration: SLIDE_MS, easing: 'linear', fill: 'forwards' });
        });
        if (!paused)
            timer = setTimeout(() => show(idx + 1), SLIDE_MS);
    }
    function close() {
        stops.forEach((s) => s());
        clearTimeout(timer);
        clearTimeout(idle);
        clearInterval(clockId);
        scene.stop();
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('fullscreenchange', onFs);
        window.removeEventListener('popstate', onBack);
        if (document.fullscreenElement)
            document.exitFullscreen?.().catch(() => { });
        root.remove();
        if (history.state && history.state.stShow)
            history.back();
    }
    history.pushState({ ...(history.state || {}), stShow: 1 }, '', location.href);
    function onBack() {
        if (!root.isConnected)
            return;
        history.replaceState({ ...(history.state || {}), stShow: 0 }, '', location.href);
        close();
    }
    window.addEventListener('popstate', onBack);
    let sw = null;
    root.addEventListener('pointerdown', (e) => { if (!e.target.closest('button'))
        sw = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    root.addEventListener('pointerup', (e) => {
        if (!sw || e.pointerId !== sw.id)
            return;
        const dx = e.clientX - sw.x;
        const dy = e.clientY - sw.y;
        sw = null;
        if (dy > 90 && dy > Math.abs(dx) * 1.3) {
            swiped = true;
            close();
            return;
        }
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            swiped = true;
            show(idx + (dx < 0 ? 1 : -1));
        }
    });
    let swiped = false;
    function onKey(e) {
        if (e.key === 'Escape')
            close();
        else if (e.key === ' ') {
            e.preventDefault();
            togglePause();
        }
        else if (e.key === 'ArrowRight')
            show(idx + 1);
        else if (e.key === 'ArrowLeft')
            show(idx - 1);
    }
    function onFs() { if (!document.fullscreenElement && root.isConnected && root.dataset.fs)
        close();
    else if (document.fullscreenElement)
        root.dataset.fs = '1'; }
    function togglePause() {
        paused = !paused;
        const btn = root.querySelector('[data-play]');
        btn.textContent = paused ? '▶' : '❚❚';
        btn.setAttribute('aria-label', t(paused ? 'pages.stats.showPlay' : 'pages.stats.showPause'));
        root.classList.toggle('paused', paused);
        if (paused) {
            clearTimeout(timer);
            bars[idx]?.getAnimations().forEach((a) => a.pause());
        }
        else
            show(idx);
    }
    root.addEventListener('click', (e) => {
        if (swiped) {
            swiped = false;
            return;
        }
        if (e.target.closest('[data-show-close]'))
            return close();
        const go = e.target.closest('[data-go]');
        if (go)
            return show(idx + Number(go.dataset.go));
        if (e.target.closest('[data-play]'))
            return togglePause();
        if (e.target.closest('.st-show-foot'))
            return;
        show(e.clientX < innerWidth / 3 ? idx - 1 : idx + 1);
    });
    root.addEventListener('pointermove', (e) => {
        root.style.setProperty('--mx', ((e.clientX / innerWidth) * 2 - 1).toFixed(3));
        root.style.setProperty('--my', ((e.clientY / innerHeight) * 2 - 1).toFixed(3));
        root.classList.remove('idle');
        clearTimeout(idle);
        idle = setTimeout(() => root.classList.add('idle'), 2000);
    });
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFs);
    show(0);
}
