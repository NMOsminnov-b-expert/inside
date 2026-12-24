import { getFormatLocale } from '../../localization/index.js';
import { fmtInt } from '../../kernel/fmt.js';
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export function createMotion() {
    let stops = [];
    let timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, reduced() ? 0 : ms));
    function stop() {
        stops.forEach((s) => s());
        timers.forEach(clearTimeout);
        stops = [];
        timers = [];
    }
    function spring(from, to, onUpdate, response = 0.55) {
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
        const halt = () => cancelAnimationFrame(id);
        stops.push(halt);
        return halt;
    }
    function roll(el, value) {
        const text = fmtInt(value);
        if (el.closest('.mshell') || reduced()) {
            el.textContent = text;
            return;
        }
        el.innerHTML = [...text].map((ch) => (/\d/.test(ch)
            ? `<span class="st-roll"><span>${[...Array(10).keys()].map((d) => `<b>${d}</b>`).join('')}</span></span>`
            : '<span class="st-roll-gap"></span>')).join('');
        const cols = [...el.querySelectorAll('.st-roll>span')];
        const digits = [...text.replace(/\D/g, '')].map(Number);
        cols.forEach((col, i) => later(() => spring(0, digits[i], (v) => {
            col.style.transform = `translateY(${-v}em)`;
            const b = Math.min(2, Math.abs(digits[i] - v) * 0.6);
            col.style.filter = b > 0.05 ? `blur(${b.toFixed(2)}px)` : '';
        }, 0.9), i * 70));
    }
    function animateIn(root) {
        root.querySelectorAll('[data-roll]').forEach((el) => roll(el, Number(el.dataset.roll)));
        const cells = [...root.querySelectorAll('.st-cal i[data-o]')];
        cells.forEach((c, k) => later(() => { c.style.opacity = c.dataset.o; }, 200 + k * 3));
        if (!reduced())
            root.querySelectorAll('.st-trend svg').forEach((el) => el.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 2000, delay: 200, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'backwards' }));
        root.querySelectorAll('.st-arc').forEach((a, i) => later(() => spring(0, Number(a.dataset.len), (x) => a.setAttribute('stroke-dasharray', `${x} ${a.dataset.c}`), 0.9), i * 90));
        root.querySelectorAll('.st-ring').forEach((r, i) => later(() => spring(0, Number(r.dataset.len), (x) => r.setAttribute('stroke-dasharray', `${x} ${r.dataset.c}`), 1.1), 150 + i * 120));
        root.querySelectorAll('.st-b i, .st-mini i').forEach((b, i) => later(() => spring(0, 1, (x) => { b.style.transform = `scaleY(${x})`; }, 0.7), (i % 12) * 35));
        root.querySelectorAll('[data-count]').forEach((el) => {
            const dec = Number(el.dataset.dec || 0);
            const show = (x) => (dec ? x.toLocaleString(getFormatLocale(), { minimumFractionDigits: dec, maximumFractionDigits: dec }) : fmtInt(x));
            const value = Number(el.dataset.count);
            if (el.closest('.mshell'))
                el.textContent = show(value);
            else
                spring(0, value, (x) => { el.textContent = show(x); }, 0.9);
        });
        requestAnimationFrame(() => root.querySelectorAll('[data-w]').forEach((el, k) => later(() => { el.style.width = el.dataset.w + '%'; }, k * 40)));
    }
    return { spring, roll, later, stop, animateIn };
}
