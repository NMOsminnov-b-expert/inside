import { motionCalm } from './motion.js';
const last = new Map();
export function bindStatusPulse(pop) {
    const { openKey, lcRecord } = pop.dataset;
    const point = pop.querySelector('[data-lc-point].cur')?.dataset.lcPoint;
    const prev = last.get(openKey);
    last.set(openKey, { record: lcRecord, point });
    if (!point)
        return;
    const from = prev?.record === lcRecord ? prev.point : null;
    if (from === point || (!from && !pop.classList.contains('open')))
        return;
    pulseStatus(pop, from);
}
function segment(dot, source, fork) {
    const end = dot.getBoundingClientRect();
    if (!end.width || !dot.offsetWidth)
        return null;
    const scale = end.width / dot.offsetWidth;
    if (fork) {
        const vertical = getComputedStyle(dot.closest('.lc-track')).flexDirection === 'column';
        return vertical ? { path: 'M-30 0 H0', length: 30 } : { path: 'M0 -14 V0', length: 14 };
    }
    const start = source?.getBoundingClientRect();
    if (!start?.width)
        return null;
    const x = (start.left - end.left + (start.width - end.width) / 2) / scale;
    const y = (start.top - end.top + (start.height - end.height) / 2) / scale;
    const length = Math.hypot(x, y);
    if (length < 2)
        return null;
    if (Math.abs(y) < 2)
        return { path: `M${x} 0 H0`, length };
    if (Math.abs(x) < 2)
        return { path: `M0 ${y} V0`, length };
    if (Math.abs(y) < 40 && dot.closest('.lc-cell.lc-low,.lc-cell.lc-rejoin')) {
        const dx = Math.sign(x) * Math.min(Math.abs(x) / 2, 60);
        return { path: `M${dx} 0 H0`, length: Math.abs(dx) };
    }
    return null;
}
function flash(dot, route, mini) {
    const layer = document.createElement('span');
    layer.className = 'lc-burst';
    layer.setAttribute('aria-hidden', 'true');
    dot.append(layer);
    const duration = route ? Math.min(890, 440 + route.length * 1.55) : 0;
    if (route) {
        const spark = document.createElement('span');
        spark.className = 'lc-glint';
        spark.style.offsetPath = `path("${route.path}")`;
        spark.style.setProperty('--trail', `${Math.min(56, route.length * .42)}px`);
        layer.append(spark);
        spark.animate([
            { offsetDistance: '0%', opacity: 0, transform: 'scale(.12)' },
            { offsetDistance: '30%', opacity: 1, transform: 'scale(1)', offset: .3 },
            { offsetDistance: '93%', opacity: 1, transform: 'scale(1)', offset: .93 },
            { offsetDistance: '100%', opacity: 0, transform: 'scale(.6)' },
        ], { duration, easing: 'cubic-bezier(.36,0,.32,1)' });
    }
    const wave = document.createElement('span');
    wave.className = 'lc-wave';
    layer.append(wave);
    const arrival = wave.animate([
        { opacity: .85, transform: mini ? 'scale(.4)' : 'scale(.85)' },
        { opacity: 0, transform: mini ? 'scale(1.25)' : 'scale(2.05)' },
    ], { duration: 385, delay: duration * .76, easing: 'ease-out' });
    const clear = () => {
        window.removeEventListener('resize', clear);
        layer.remove();
    };
    window.addEventListener('resize', clear, { once: true });
    arrival.finished.then(clear, clear);
}
export function pulseStatus(pop, from = null) {
    if (motionCalm() || typeof pop.animate !== 'function')
        return;
    const open = pop.classList.contains('open');
    requestAnimationFrame(() => {
        if (!pop.isConnected || motionCalm() || open !== pop.classList.contains('open'))
            return;
        const points = [...pop.querySelectorAll('.lc-step[data-lc-point]')];
        const current = pop.querySelector('.cur[data-lc-point]');
        const fork = current?.classList.contains('lc-fork');
        const start = from ? points.findIndex(p => p.dataset.lcPoint === from) : points.indexOf(current) - 1;
        const dots = open ? points.map(p => p.querySelector('.lc-dot')) : [...pop.querySelectorAll('.lc-mini-dot')];
        const dot = open ? current?.querySelector('.lc-dot') : pop.querySelector('.lc-mini-dot.cur');
        const target = open || dot?.offsetWidth ? dot : pop.querySelector('.lc-mini-mark');
        if (!target?.offsetWidth)
            return;
        pop.querySelector('.lc-burst')?.remove();
        const route = target === dot ? segment(dot, dots[start], fork) : null;
        flash(target, route, !open);
    });
}
