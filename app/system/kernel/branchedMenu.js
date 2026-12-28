const SVG = 'http://www.w3.org/2000/svg';
const prevActive = new Map();
const moves = new Map();
const DRAW = 400;
const seenOpen = new Set();
const prevMarker = new Map();
const TP = { branch: 'tp-branch', leaf: 'tp-leaf', row: 'tp-row', kids: 'tp-kids' };
const num = (el, name) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;
const idOf = (kid) => kid.dataset.bmId || kid.dataset.tpId || kid.dataset.tpBranch;
const rowOf = (kid, c) => (kid.classList.contains(c.branch) ? kid.querySelector(`:scope > .${c.row}`) : kid);
const rowY = (kid, kids, c) => {
    const row = rowOf(kid, c);
    let y = row.offsetHeight / 2;
    for (let el = row; el && el !== kids; el = el.offsetParent)
        y += el.offsetTop;
    return y;
};
function path(d, cls) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    p.setAttribute('class', cls);
    return p;
}
function measureBranch(kids, c) {
    const list = [...kids.children].filter((k) => k.matches(`.${c.leaf}, .${c.branch}`));
    if (!list.length || !list[0].offsetHeight)
        return null;
    const indent = num(kids, '--bm-indent');
    const trunk = num(kids, '--bm-trunk');
    const ys = list.map((k) => rowY(k, kids, c));
    const lead = list.map((k) => { const f = rowOf(k, c).firstElementChild; return f ? f.offsetLeft : 0; });
    const base = num(kids, '--bm-row-lead') || Math.min(...lead);
    const ends = lead.map((x) => x - base);
    const r = Math.min(num(kids, '--bm-radius'), Math.min(...list.map((k) => rowOf(k, c).offsetHeight)) / 2 - 2);
    const active = list.find((k) => k.matches(`.${c.leaf}.on, .${c.branch}:has(.${c.row}.on)`));
    return { kids, list, indent, trunk, ys, ends, r, height: kids.offsetHeight, activeId: active ? idOf(active) : null };
}
function writeBranch(m, animate, c, now) {
    const { kids, list, indent, trunk, ys, ends, r, activeId } = m;
    const key = `${c.key}:${idOf(kids.parentElement)}`;
    let svg = kids.querySelector(':scope > svg.bm-lines');
    const endX = (i) => indent - 8 + ends[i];
    const elbow = (y, i) => `V ${y - r} A ${r} ${r} 0 0 0 ${trunk + r} ${y} H ${endX(i)}`;
    const len = (y, i) => y - r + (Math.PI * r) / 2 + (endX(i) - trunk - r);
    const was = prevActive.has(key) ? prevActive.get(key) : null;
    const run0 = moves.get(key);
    const geo = `${indent}|${trunk}|${r}|${m.height}|${ys.join(',')}|${ends.join(',')}|${list.map(idOf).join(',')}`;
    if (svg && svg._bmGeo === geo && was === activeId && !(run0 && now - run0.t0 < DRAW))
        return null;
    const fresh = !svg;
    if (fresh) {
        svg = document.createElementNS(SVG, 'svg');
        svg.setAttribute('class', 'bm-lines');
        svg.setAttribute('aria-hidden', 'true');
        if (seenOpen.has(key))
            svg.classList.add('shown');
        kids.prepend(svg);
    }
    svg._bmGeo = geo;
    svg.setAttribute('width', String(indent + Math.max(...ends)));
    svg.setAttribute('height', String(m.height));
    svg.replaceChildren(path(`M ${trunk} 0 V ${ys[ys.length - 1] - r}`, 'bm-base'));
    ys.forEach((y, i) => svg.append(path(`M ${trunk} ${y - r} A ${r} ${r} 0 0 0 ${trunk + r} ${y} H ${endX(i)}`, 'bm-base')));
    const move = animate && was !== activeId;
    if (move)
        moves.set(key, { from: was, to: activeId, t0: now });
    const run = moves.get(key);
    const k = run && run.to === activeId ? Math.min(1, (now - run.t0) / DRAW) : 1;
    const resume = !move && k < 1;
    const e = 1 - (1 - k) ** 4;
    const reach = list.map((kid, i) => {
        const p = path(`M ${trunk} 0 ${elbow(ys[i], i)}`, 'bm-reach');
        const L = len(ys[i], i);
        const id = idOf(kid);
        p.style.strokeDasharray = String(L);
        let start = id === activeId ? 0 : L;
        if (move)
            start = id === was ? 0 : L;
        else if (resume)
            start = id === run.to ? L * (1 - e) : id === run.from ? L * e : L;
        p.style.strokeDashoffset = String(start);
        p.style.transition = 'none';
        svg.append(p);
        return [p, id, L];
    });
    prevActive.set(key, activeId);
    if (!seenOpen.has(key)) {
        seenOpen.add(key);
        requestAnimationFrame(() => svg.classList.add('shown'));
    }
    return () => reach.forEach(([p, id, L]) => {
        if (move || resume)
            p.style.transition = resume ? `stroke-dashoffset ${Math.round(DRAW * (1 - k))}ms var(--bm-ease)` : '';
        p.style.strokeDashoffset = String(id === activeId ? 0 : L);
    });
}
function drawMarker(body, animate, c) {
    let m = body.querySelector(':scope > .bm-marker');
    if (!m) {
        m = document.createElement('i');
        m.className = 'bm-marker';
        m.setAttribute('aria-hidden', 'true');
        body.prepend(m);
    }
    const sec = [...body.children].find((k) => k.matches(`.${c.branch}.open`) && k.querySelector(`.${c.row}.on`));
    if (!sec) {
        m.classList.remove('shown');
        return;
    }
    const head = sec.querySelector(`:scope > .${c.row}`);
    const top = (head.offsetParent === sec ? sec.offsetTop : 0) + head.offsetTop + (head.offsetHeight - 16) / 2;
    const pk = c.key;
    const was = prevMarker.get(pk);
    if (was != null && m.style.top === '') {
        m.style.transition = 'none';
        m.style.top = `${was}px`;
        void m.offsetHeight;
    }
    if (!animate || was == null)
        m.style.transition = 'none';
    m.style.top = `${top}px`;
    m.classList.add('shown');
    void m.offsetHeight;
    m.style.transition = '';
    prevMarker.set(pk, top);
}
function draw(body, animate, c) {
    const pk = c.key;
    const open = new Set([...body.querySelectorAll(`.${c.branch}.open`)].map((b) => `${pk}:${idOf(b)}`));
    [...seenOpen].forEach((k) => { if (k.startsWith(`${pk}:`) && !open.has(k))
        seenOpen.delete(k); });
    const plans = [...body.querySelectorAll(`.${c.branch}.open > .${c.kids}`)].map((kids) => measureBranch(kids, c)).filter(Boolean);
    const now = performance.now();
    const finish = plans.map((m) => writeBranch(m, animate, c, now)).filter(Boolean);
    if (finish.length) {
        void body.getBoundingClientRect();
        finish.forEach((f) => f());
    }
    drawMarker(body, animate, c);
}
export function branchedMenu(body, opts = {}) {
    if (!body || body._bm)
        return;
    const c = { ...TP, ...opts };
    if (!c.key)
        c.key = body.closest('[data-tpane]')?.dataset.tpane;
    let frame = 0;
    let pend = false;
    const run = (animate) => {
        pend = pend || animate;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => { const a = pend; pend = false; draw(body, a, c); });
    };
    body._bm = new MutationObserver((recs) => {
        const own = (n) => n.nodeType !== 1 || n.matches('svg.bm-lines, .bm-marker') || n.closest('svg.bm-lines');
        if (recs.some((r) => (r.type === 'attributes' && !own(r.target)) || [...r.addedNodes].some((n) => !own(n))))
            run(true);
    });
    body._bm.observe(body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    body.addEventListener('transitionend', (e) => { if (!e.target.closest('svg.bm-lines, .bm-marker'))
        run(false); });
    body.addEventListener('animationend', () => run(false));
    if (typeof ResizeObserver !== 'undefined')
        new ResizeObserver(() => run(false)).observe(body);
    run(true);
}
