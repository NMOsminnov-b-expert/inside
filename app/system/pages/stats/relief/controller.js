"use strict";
window.startRelief = function startRelief({ areas: DATA, towns, kinds, codes, maskUrl, heights, closeMap }) {
    const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
    const icons = {
        map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
        mountain: 'M2 19L10 5l5 8 3-4 5 10z M7 11l3 2 3-2',
        layers: 'M12 3L2 8l10 5 10-5z M2 12l10 5 10-5M2 16l10 5 10-5',
        bars: 'M4 5h15M4 10h11M4 15h8M4 20h4',
        sun: 'M12 7a5 5 0 1 0 .01 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
        moon: 'M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11z',
        full: 'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
        plus: 'M5 12h14M12 5v14',
        minus: 'M5 12h14',
        home: 'M4 10l8-7 8 7v10h-6v-6h-4v6H4Z',
        tag: 'M3 4h18v13H10l-5 4v-4H3z M7 9h10M7 12h5',
        list: 'M8 5h13M8 12h13M8 19h13M3 5h.6M3 12h.6M3 19h.6',
        x: 'M6 6l12 12M6 18L18 6',
        info: 'M12 2a10 10 0 1 0 .01 0M12 11v5M12 7v.3',
        play: 'M6 4l13 8-13 8z',
        pause: 'M8 5v14M16 5v14',
        pin: 'M12 22S4 15 4 10a8 8 0 0 1 16 0c0 5-8 12-8 12zM12 7a3 3 0 1 0 .1 0',
        estate: 'M3 21V4h11v17M14 10h7v11M1 21h22M7 8h3M7 12h3M7 16h3M17 14h1',
        structure: 'M3 8C3 3 21 3 21 8S3 13 3 8ZM3 8v8c0 5 18 5 18 0V8M7 12v6m5-6v7m5-7v6',
        car: 'M3 17V9l2-5h11v13H8M3 17h1M16 9h3l3 4v4h-1M16 17h1M6 15a2 2 0 1 0 .01 0M19 15a2 2 0 1 0 .01 0M3 10h13',
        gear: 'M9 3h6l.6 3 2 1 3-.4 2 5-2.7 1.7-.5 2 1.6 2.4-4 3.3-2.6-1.6H10L7 21l-4-4 1.8-2.5-.4-2L2 11l2-5 3 .8 1.8-1zM12 9a3.5 3.5 0 1 0 .01 0',
        arrow: 'M9 6l6 6-6 6',
    };
    const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
    $$('[data-icon]').forEach((b) => {
        b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon));
        if (b.title)
            b.setAttribute('aria-label', b.title);
    });
    const cats = [
        ['Всё имущество', 'teal', 'layers', codes.map((_, i) => i)],
        ...kinds.map(([name, tone, indices], i) => [
            name,
            tone.replace('--tone-', ''),
            ['estate', 'structure', 'car', 'gear'][i],
            indices,
        ]),
    ];
    let pick = 0, cat = 0, heat = false, tour = 0, labels = true, mask, selectedLayer = '', timer, raf;
    const n = (id, k = cat) => cats[k][3].reduce((s, c) => s + DATA[id].v[c], 0), fmt = (x) => x.toLocaleString('ru-RU'), pct = (x, y) => (y ? (100 * x) / y : 0).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + ' %', clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    const { edge, spread, placeTowns } = window.reliefLabels;
    const stage = $('#stage'), earth = $('#earth'), ctx = $('#overlay').getContext('2d'), maskImg = new Image(), dialog = $('dialog');
    const locs = [
        null,
        [207, 451, 15],
        [508, 435, 8],
        [365, 144, 10],
        [326, 255, 15],
        [1005, 210, 16],
        [702, 111, 5],
        [726, 304, 23],
        [622, 90, 43],
        [421, 373, 23],
    ];
    const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9], rank = () => ids.slice().sort((a, b) => n(b) - n(a)), reduce = matchMedia('(prefers-reduced-motion:reduce)');
    let W, H, scale = 1, baseX, baseY, cam = { x: 0, y: 0, z: 1 }, dest = { ...cam }, small, tiny, bands;
    maskImg.onload = () => {
        let cv = document.createElement('canvas');
        cv.width = 2560;
        cv.height = 1172;
        let c = cv.getContext('2d');
        c.drawImage(maskImg, 0, 0);
        const d = c.getImageData(0, 0, 2560, 1172).data;
        mask = new Uint8Array(2560 * 1172);
        for (let i = 0; i < mask.length; i++)
            mask[i] = Math.round(d[i * 4] / 30);
        paint(0);
    };
    maskImg.src = maskUrl;
    function paint(hover) {
        if (!mask)
            return;
        let flag = [cat, pick, heat, hover].join('_');
        if (flag === selectedLayer)
            return;
        selectedLayer = flag;
        const im = ctx.createImageData(2560, 1172), d = im.data, maximum = Math.max(...ids.slice(0, 7).map((i) => n(i))), min = Math.min(...ids.slice(0, 7).map((i) => n(i)));
        const colors = ids.map((i) => {
            const v = clamp(Math.sqrt((n(i) - min) / (maximum - min)), 0, 1);
            let co = heat ? [45 + v * 2, 85 + v * 133, 133 + v * 58, 196] : [0, 0, 0, 0];
            if (pick && pick <= 7 && pick !== i && !heat)
                co = [5, 16, 32, 125];
            if (i === pick || i === hover)
                co = heat ? [...co.slice(0, 3), 232] : [42, 219, 185, i === pick ? 26 : 15];
            return co;
        });
        for (let i = 0; i < mask.length; i++) {
            let k = mask[i];
            if (!k)
                continue;
            let color = colors[k - 1], o = i * 4, edge = mask[i - 2] !== k || mask[i + 2] !== k || mask[i - 5120] !== k || mask[i + 5120] !== k;
            if (edge) {
                d[o] = k === pick ? 255 : 219;
                d[o + 1] = 248;
                d[o + 2] = 241;
                d[o + 3] = k === pick ? 255 : heat ? 178 : 78;
            }
            else {
                d[o] = color[0];
                d[o + 1] = color[1];
                d[o + 2] = color[2];
                d[o + 3] = color[3];
            }
        }
        ctx.putImageData(im, 0, 0);
    }
    function camera(z, x, y, animate = true) {
        $('#stats').classList.toggle('focus', !!pick || z > 1.01);
        z = clamp(z, 1, 3.8);
        dest = {
            x: clamp(x, -(z - 1) * scale * 660, (z - 1) * scale * 660),
            y: clamp(y, -(z - 1) * scale * 340, (z - 1) * scale * 340),
            z,
        };
        if (tiny) {
            measure();
            if (!touches.size)
                settleTowns();
        }
        cancelAnimationFrame(raf);
        const s = performance.now(), prev = { ...cam };
        function tick(t) {
            let p = animate && !reduce.matches
                ? ((v) => v * v * (3 - 2 * v))(clamp((t - s) / (Math.abs(prev.z - z) > 0.3 ? 940 : 440), 0, 1))
                : 1;
            for (let k in dest)
                cam[k] = prev[k] + p * (dest[k] - prev[k]);
            layout();
            if (p < 1)
                raf = requestAnimationFrame(tick);
        }
        tick(s);
    }
    function resize() {
        W = stage.clientWidth;
        H = stage.clientHeight;
        small = W < 731;
        const was = tiny;
        tiny = W < 590;
        let top = small ? 111 : W < 1160 ? 88 : 57, bot = small ? 75 : 35;
        scale = Math.min((W - (small ? 12 : W < 1160 ? 106 : 125)) / 1280, (H - top - bot) / 555);
        baseX = W / 2;
        baseY = top + (H - top - bot) * 0.49;
        if (!small)
            baseX -= 14;
        if (tiny) {
            const stats = $('#stats'), row = 44;
            stats.classList.remove('focus');
            const from = stats.offsetTop + stats.offsetHeight + 8, room = H - 56 - from - row * 2;
            scale = Math.min((W - 12) / 1280, (room - 10) / 515);
            const spare = Math.max(0, room - 515 * scale), gap = Math.min(20, spare / 2);
            const top = from + (spare - gap * 2) / 2 + row;
            bands = { top, bottom: top + gap * 2 + 515 * scale };
            baseY = top + gap + 247 * scale;
        }
        earth.style.width = 3840 + 'px';
        earth.style.height = 1758 + 'px';
        if (was !== undefined && was !== tiny)
            basicUpdate();
        else
            recalc();
        camera(1, 0, 0, false);
    }
    let elements = [], sizes = [], blocks = [];
    function recalc() {
        sizes = elements.map((b) => {
            b.style.display = 'flex';
            return [b.offsetWidth, b.offsetHeight];
        });
        measure();
    }
    function measure() {
        let r = stage.getBoundingClientRect();
        blocks = $$('#stats,.tools,#tools,.legend').map((b) => {
            let t = b.getBoundingClientRect(), gap = tiny && b.classList.contains('focus') ? 9 : 4;
            return [t.left - r.left - gap, t.top - r.top - gap, t.right - r.left + gap, t.bottom - r.top + gap];
        });
    }
    function slots(s, ox, oy) {
        const at = {}, row = (list, shift, place) => spread(list.map((id, k) => ox + locs[id][0] * s + shift[k]), list.map((id) => sizes[id - 1][0]), W)
            .forEach((x, k) => (at[list[k]] = [x, place(sizes[list[k] - 1][1])]));
        row([3, 8, 6, 5], [-16, -12, 14, 12], () => bands.top);
        row([1, 9, 2, 7], [-14, -8, 14, 30], (h) => bands.bottom + h);
        at[4] = [6 + sizes[3][0] / 2, oy + locs[4][1] * s + 10 + sizes[3][1] / 2];
        return at;
    }
    function layout() {
        const s = cam.z * scale, ox = baseX + cam.x - 640 * s, oy = baseY + cam.y - 293 * s;
        townLayout(s, ox, oy);
        earth.style.transform = `translate3d(${ox}px,${oy}px,0) scale(${s / 3})`;
        if (!elements.length)
            return;
        const near = tiny && cam.z < 1.24 ? slots(s, ox, oy) : null;
        let occupied = blocks.slice();
        let order = ids.slice().sort((a, b) => Number(b === pick) - Number(a === pick));
        order.forEach((i) => {
            let j = i - 1, b = elements[j];
            const id = j + 1, [u, v, l] = locs[id], x = ox + u * s, y = oy + v * s, stem = small ? l * 0.56 : l;
            const hide = (!labels && pick !== id) || x < 10 || x > W - 10 || y < H * 0.04 || y > H - (small ? 52 : 5);
            b.hidden = hide;
            b.style.display = hide ? 'none' : 'flex';
            if (hide)
                return;
            let left = x, bottom = y - stem;
            if (W < 1150 && cam.z < 1.18) {
                if (id === 8)
                    bottom -= 15;
                if (id === 2)
                    bottom += 4;
                if (id === 9)
                    bottom -= 6;
                if (id === 6)
                    left += 18;
            }
            if (near)
                [left, bottom] = near[id];
            let [bw, bh] = sizes[j];
            left = clamp(left, bw / 2 + 6, W - 6 - bw / 2);
            if (bottom < bh + 5)
                bottom = bh + 5;
            let fits = () => bottom >= bh + 2 &&
                bottom < H - 2 &&
                !(tiny && ids.some((k) => Math.abs(ox + locs[k][0] * s - left) < bw / 2 + 5 && Math.abs(oy + locs[k][1] * s - bottom + bh / 2) < bh / 2 + 5)) &&
                !occupied.some(([l, t, r, d]) => left + bw / 2 + 3 > l && left - bw / 2 - 3 < r && bottom + 3 > t && bottom - bh - 3 < d);
            if (!fits()) {
                let oldLeft = left, oldY = bottom;
                for (let [a, b] of [
                    [0, -12],
                    [0, 12],
                    [20, 0],
                    [-20, 0],
                    [35, 0],
                    [-35, 0],
                    [0, -30],
                    [0, 35],
                    [45, 15],
                    [-45, -10],
                    [0, 58],
                    [75, 0],
                    [-75, 0],
                    [0, 95],
                    ...(tiny
                        ? [
                            [0, bh + 24],
                            [bw / 2 + 16, bh / 2],
                            [-bw / 2 - 16, bh / 2],
                            [bw / 2, bh + 24],
                            [-bw / 2, bh + 24],
                            [bw / 2, -12],
                            [-bw / 2, -12],
                        ]
                        : []),
                ]) {
                    left = clamp(oldLeft + a, bw / 2 + 6, W - 6 - bw / 2);
                    bottom = oldY + b;
                    if (fits())
                        break;
                }
                if (!fits()) {
                    b.style.display = 'none';
                    return;
                }
            }
            occupied.push([left - bw / 2, bottom - bh, left + bw / 2, bottom]);
            b.style.left = left + 'px';
            b.style.top = bottom + 'px';
            b.style.setProperty('--stem', Math.max(0, y - bottom) + 'px');
            let dy = y - bottom, dx = x - left;
            if (tiny) {
                const [px, py] = edge([x, y], [left - bw / 2, bottom - bh, left + bw / 2, bottom]);
                dx = x - px;
                dy = y - py;
                b.style.setProperty('--ax', px - left + bw / 2 - 1 + 'px');
                b.style.setProperty('--ay', py - bottom + bh - 1 + 'px');
            }
            b.style.setProperty('--dx', dx + 'px');
            b.style.setProperty('--dy', dy + 'px');
            b.style.setProperty('--angle', -Math.atan2(dx, dy) + 'rad');
            b.style.setProperty('--stem', Math.hypot(dx, dy) + 'px');
        });
        $('#minus').disabled = cam.z <= 1.001;
        $('#plus').disabled = cam.z >= 3.799;
    }
    function basicUpdate() {
        const a = DATA[pick], total = n(pick);
        $('.loc').innerHTML = `<button id="place" title="Выбрать регион">${icon('pin')}${tiny ? a.name.replace(' область', '') : a.name} ${icon('arrow')}</button>`;
        $('#place').onclick = ranking;
        $('#total').textContent = fmt(total);
        $('#stats').classList.toggle('focus', !!pick || cam.z > 1.01);
        $('.small').innerHTML =
            cat || pick
                ? `<span>${cats[cat][0]}</span>${pick ? '<span>' + pct(total, n(0)) + ' по стране</span>' : ''}`
                : `<span><b>${fmt(a.g)}</b> ведомств</span><span><b>${fmt(a.n)}</b> подведомственных</span>`;
        $('#heading').textContent = pick ? a.name : 'Кыргызстан';
        $('#desc').textContent = pick ? ` · Ведомств ${a.g}   /   Подведомственных ${a.n}` : ' · Выберите вид имущества';
        $('#unknown').innerHTML = `Вне карты <b>${fmt(n(10))}</b> ${icon('info')}`;
        $('#pins').innerHTML = ids
            .map((i) => `<button class="pin ${i > 7 ? 'city' : ''} ${pick === i ? 'sel' : ''}" aria-pressed="${i === pick}" data-i="${i}" title="${DATA[i].name} · ${pct(n(i), n(0))} по стране"><span class="nm">${DATA[i].name.replace(' область', '').replace('г. ', '').replace('-Абад', tiny ? '-<br>Абад' : '-Абад')}</span><span class="val">${fmt(n(i))}</span></button>`)
            .join('');
        elements = $$('.pin');
        $('.filters').innerHTML = cats
            .map(([name, tone, ico], i) => `<button class="tab ${i === cat ? 'on' : ''}" style="--tone:var(--${tone})" data-cat="${i}" aria-pressed="${i === cat}"><div class="row">${icon(ico)}${name}<i></i></div><div class="stat"><b>${fmt(n(pick, i))}</b><small>${pct(n(pick, i), n(pick, 0))}</small></div></button>`)
            .join('');
        let vals = ids.slice(0, 7).map((i) => n(i));
        $('#scale').innerHTML = heat
            ? `<div class="hint">Количество по областям</div><div class="line">${fmt(Math.min(...vals))}<i class="ramp"></i>${fmt(Math.max(...vals))}</div>`
            : '<div class="line"><span class="badge ob">Области</span><span class="badge">Города</span></div>';
        recalc();
        layout();
        paint(0);
    }
    function panel(title, html) {
        stop();
        $('#dtitle').textContent = title;
        $('#body').innerHTML = html;
        if (!dialog.open)
            dialog.showModal();
        dialog.scrollTop = 0;
    }
    function ranking() {
        panel('По регионам', `<p>${cats[cat][0]} · ${fmt(n(0))} по стране</p>` +
            [0, ...rank(), 10]
                .map((i) => `<button data-select="${i}" class="rank ${i === pick ? 'now' : ''}" style="--tone:var(--${cats[cat][1]});--pct:${n(i) / n(rank()[0])}">${DATA[i].name}<b>${fmt(n(i))}</b>${i && i !== 10 ? '<i></i>' : ''}</button>`)
                .join(''));
    }
    function details(i) {
        const a = DATA[i];
        panel(a.name, `<p>Всего имущества · ${fmt(n(i, 0))} <br>Ведомства · ${a.g} &nbsp; Подведомственные · ${a.n}</p>` +
            (i === 10
                ? `<p>В этих строках описи регион не определён. ${cat ? cats[cat][0] + ' · ' + fmt(n(10)) + '. ' : ''} В общий итог входит ${fmt(n(10, 0))} единиц (${pct(n(10, 0), n(0, 0))}). На карте им не присвоена точка.</p>`
                : '') +
            cats
                .slice(1)
                .map(([name, tone, , list], j) => `<div class="row kind" style="--tone:var(--${tone})">${name}<b>${fmt(n(i, j + 1))}</b></div>` +
                list
                    .map((k) => `<div class="row code"><span><em>${codes[k].slice(0, 5)}</em>${codes[k].slice(6)}</span><b>${fmt(a.v[k])}</b></div>`)
                    .join(''))
                .join(''));
    }
    let second = 0;
    function compare() {
        const order = rank();
        let left = pick || order[0], right = second && second !== left ? second : order.find((id) => id !== left);
        const opts = (id) => order.map((k) => '<option value="' + k + '" ' + (k === id ? 'selected' : '') + '>' + DATA[k].name + '</option>').join('');
        panel('Сравнение регионов', '<p>Сводный реестр · 03.11.2026</p><div class="selectors"><select id="lhs" aria-label="Первый регион">' +
            opts(left) +
            '</select><select id="rhs" aria-label="Второй регион">' +
            opts(right) +
            '</select></div><div id="compareRows"></div>');
        function refresh() {
            second = right;
            const a = $('#lhs'), b = $('#rhs');
            a.value = left;
            b.value = right;
            $('#compareRows').innerHTML = cats
                .map(([name, tone], i) => {
                const x = n(left, i), y = n(right, i), m = Math.max(x, y), dif = Math.abs(x - y);
                return ('<div class="cmp ' +
                    (cat === i ? 'chosen' : '') +
                    '"><div class="row"><b style="color:var(--' +
                    tone +
                    ')">' +
                    name +
                    '</b><span>Разница ' +
                    fmt(dif) +
                    '</span></div><div class="pairval"><strong>' +
                    fmt(x) +
                    '<i style="width:' +
                    (x / m) * 100 +
                    '%"></i></strong><strong>' +
                    fmt(y) +
                    '<i style="width:' +
                    (y / m) * 100 +
                    '%"></i></strong></div></div>');
            })
                .join('');
            a.onchange = () => {
                if (+a.value === right)
                    right = left;
                left = +a.value;
                refresh();
            };
            b.onchange = () => {
                if (+b.value === left)
                    left = right;
                right = +b.value;
                refresh();
            };
        }
        refresh();
    }
    $('#compare').onclick = compare;
    $('#rank').onclick = ranking;
    $('#unknown').onclick = () => details(10);
    $('#details').onclick = () => details(pick);
    $('#info').onclick = () => panel('О карте', `<p>Сводный реестр E-State · Описи на 3 ноября 2026 года. Это разовый срез. Значения отражают количество единиц имущества по восьми кодам.</p><p>Всего ${fmt(n(0, 0))}. На карте ${fmt(n(0, 0) - n(10, 0))}. Без региона ${fmt(n(10, 0))}. Доли считаем от полного итога. Ведомства и подведомственные показаны для всех видов имущества.</p><p>Регион определён по адресу и названию в описи. Города Бишкек и Ош учитываются отдельно. Подписи областей показывают сводные данные. Местоположение отдельных объектов здесь не указано.</p><p>В режиме «По количеству» яркость показывает количество по семи областям с нелинейной шкалой (квадратный корень). Городские итоги вынесены отдельно.</p><p>Выберите область или город. Увеличивайте карту кнопками, колёсиком или двумя пальцами. Нажмите на домик для возврата. Стрелки переключают регионы, пробел запускает показ.</p><p>Рельеф по данным <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> (Mapzen, AWS, SRTM и GMTED2010 — USGS, ETOPO1 — NOAA). Цвета поверхности основаны на <a href="https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/" target="_blank" rel="noopener">NASA Blue Marble: Next Generation</a> через GIBS. Для наглядности высоты усилены. Освещение и снег смоделированы. Горные фоны в миниатюрах используют фрагменты рельефа регионов в условном масштабе. Границы geoBoundaries, © участники OpenStreetMap, ODbL 1.0. Использованы материалы E-State.</p>`);
    $('#close').onclick = () => dialog.close();
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) {
            let r = dialog.getBoundingClientRect();
            if (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
                dialog.close();
        }
        const b = e.target.closest('[data-select]');
        if (!b)
            return;
        let i = +b.dataset.select;
        if (i === 10)
            return details(i);
        dialog.close();
        choose(i);
    });
    function step(inc = 1) {
        let order = rank(), pos = order.indexOf(pick);
        if (pos < 0 && inc < 0)
            pos = 0;
        choose(order[(pos + inc + 9) % 9], true);
    }
    $('#theme').onclick = () => {
        let r = document.documentElement;
        let light = r.dataset.theme === 'dark';
        r.dataset.theme = light ? 'light' : 'dark';
        $('#theme').innerHTML = icon(light ? 'moon' : 'sun');
    };
    if (!document.fullscreenEnabled)
        $('#full').hidden = true;
    $('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
    $('#home').onclick = () => choose(0);
    $('#exitMap').onclick = closeMap;
    if (document.documentElement.dataset.theme === 'light')
        $('#theme').innerHTML = icon('moon');
    $('#show').onclick = () => {
        labels = !labels;
        $('#show').classList.toggle('active', !labels);
        $('#show').title = labels ? 'Скрыть подписи' : 'Показать подписи';
        $('#show').setAttribute('aria-label', $('#show').title);
        layout();
        regions();
    };
    function zoom(z, x = baseX, y = baseY, anim = true) {
        stop();
        z = clamp(z, 1, 3.8);
        let ratio = z / cam.z;
        camera(z, cam.x * ratio + (x - baseX) * (1 - ratio), cam.y * ratio + (y - baseY) * (1 - ratio), anim);
    }
    $('#plus').onclick = () => zoom(dest.z * 1.35);
    $('#minus').onclick = () => zoom(dest.z / 1.35);
    const pos = (e) => [e.clientX - stage.getBoundingClientRect().left, e.clientY - stage.getBoundingClientRect().top];
    function hit(e) {
        if (!mask)
            return 0;
        let [x, y] = pos(e), s = cam.z * scale, u = Math.floor(((x - baseX - cam.x) / s + 640) * 2), v = Math.floor(((y - baseY - cam.y) / s + 293) * 2);
        return u >= 0 && u < 2560 && v >= 0 && v < 1172 ? mask[v * 2560 + u] : 0;
    }
    let touches = new Map(), start = null, dragged = false, over = 0;
    stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        zoom(cam.z * Math.exp(-e.deltaY * 0.002), ...pos(e), false);
    }, { passive: false });
    const distance = () => {
        let [p, q] = [...touches.values()];
        return Math.hypot(q[0] - p[0], q[1] - p[1]);
    };
    stage.onpointerdown = (e) => {
        if (e.target.closest('button:not(.pin)') || e.button > 0)
            return;
        stop();
        touches.set(e.pointerId, pos(e));
        if (touches.size === 1) {
            start = pos(e);
            dragged = false;
        }
        else
            dragged = true;
    };
    stage.onpointermove = (e) => {
        const p = pos(e), old = touches.get(e.pointerId);
        if (old) {
            let d = touches.size === 2 ? distance() : 0;
            touches.set(e.pointerId, p);
            if (d) {
                let [a, b] = [...touches.values()];
                zoom((cam.z * distance()) / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, false);
                return;
            }
            if (Math.hypot(start[0] - p[0], start[1] - p[1]) > 5)
                dragged = true;
            if (dragged) {
                stage.setPointerCapture(e.pointerId);
                camera(cam.z, cam.x + p[0] - old[0], cam.y + p[1] - old[1], false);
            }
            return;
        }
        if (tour || e.pointerType !== 'mouse' || pick)
            return;
        let id = e.target.closest('button') ? 0 : hit(e);
        if (id !== over) {
            over = id;
            paint(id);
            stage.style.cursor = id ? 'pointer' : cam.z > 1 ? 'grab' : 'default';
        }
    };
    stage.onpointerleave = () => {
        over = 0;
        paint(0);
    };
    stage.onpointerup = stage.onpointercancel = (e) => {
        touches.delete(e.pointerId);
        if (!tiny || !dragged || touches.size)
            return;
        settleTowns();
        layout();
    };
    stage.onclick = (e) => {
        if (dragged && e.detail)
            return;
        const b = e.target.closest('button');
        if (b && !b.dataset.i)
            return;
        let i = b ? Number(b.dataset.i) : hit(e);
        if (i)
            choose(pick === i ? 0 : i);
    };
    document.addEventListener('keydown', (e) => {
        if (dialog.open)
            return;
        if (e.key === 'Escape') {
            e.preventDefault();
            closeMap();
            return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            stop();
            step(e.key === 'ArrowRight' ? 1 : -1);
        }
        if (e.code === 'Space' && !e.target.closest('button')) {
            e.preventDefault();
            $('#tour').click();
        }
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden)
            stop();
    });
    const sources = [
        ['Бишкек · Ала-Тоо', 'https://kaktus.media/doc/462605_42_i_7_temperatyrnye_rekordy_iulia_v_bishkeke_grafiki.html'],
        [
            'Ош · Сулайман-Тоо',
            'https://weproject.media/en/articles/detail/osh-in-one-day-where-to-go-and-what-to-see-in-the-southern-capital-of-kyrgyzstan/',
        ],
        ['Чуйская область · Бурана', 'https://style.rbc.ru/impressions/65200cd19a7947d4e0aee54e'],
        ['Иссык-Куль · побережье', 'https://ru.sputnik.kg/20250629/issyk-kul-lavrov-evraziya-1094977100.html'],
        ['Узген · минарет и мавзолеи', 'https://me-frai.livejournal.com/361874.html'],
        ['Талас · Манас-Ордо', 'https://sputnik.kg/20210829/talastagy-ehgemenduuluk-majramy-1053725284.html'],
        ['Баткен · цветение абрикосов', 'https://ru.kabar.kg/news/sakura-kyrgyzstana-v-batkene-cvetet-abrikosovyj-sad-foto/'],
        ['Нарынская область · Таш-Рабат', 'https://www.wilton-photography.com/news-stories/the-lonely-caravanserai-at-tash-rabat'],
        [
            'Арсланбоб · горное село',
            'https://www.nationalgeographic.com/travel/article/wild-and-beautiful-places-adventure-hiking-trekking',
        ],
        ['Каракол · Троицкий собор', 'https://www.advantour.com/kyrgyzstan/tours/valleys-and-canyons-of-kyrgyzstan.htm'],
        ['Бишкек · стадион', 'https://www.vb.kg/doc/400763_bishkekte_22_23_mayda_jenil_atletika_bouncha_festival_otot.html'],
        ['Бишкек · городской транспорт', 'https://kg.akipress.org/news%3A2447902'],
    ];
    const shell = $('#cinema'), target = $('#viewport'), tab = $('#models'), playBtn = $('#tour');
    const timeOfDay = $('#timeOfDay');
    function setLight(warm) {
        stage.classList.toggle('sunset', warm);
        timeOfDay.setAttribute('aria-pressed', String(warm));
        timeOfDay.title = warm ? 'Вернуть дневное освещение' : 'Показать в вечернем свете';
        timeOfDay.setAttribute('aria-label', timeOfDay.title);
        timeOfDay.innerHTML =
            '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 17h20M5 20h14M6 14a6 6 0 0 1 12 0M12 2v3m8.5.5-2.1 2.1M3.5 5.5l2.1 2.1M2 13h1.5m17 0H22"/></svg><span>' +
                (warm ? 'Закат' : 'День') +
                '</span>';
    }
    setLight(false);
    timeOfDay.onclick = () => {
        stop();
        setLight(!stage.classList.contains('sunset'));
    };
    let player, showing = false, swap, fly, cue = -1, paused = false, place = '', rows = [], error = false;
    const slides = [
        [8, '', 'Площадь Ала-Тоо'],
        [6, '', 'Башня Бурана'],
        [5, '', 'Побережье Иссык-Куля'],
        [5, 'Каракол', 'Свято-Троицкий собор'],
        [7, '', 'Таш-Рабат'],
        [9, '', 'Сулайман-Тоо'],
        [2, '', 'Узгенский комплекс'],
        [1, '', 'Абрикосовые сады'],
        [4, '', 'Арсланбоб'],
        [3, '', 'Манас-Ордо'],
        [0, '', 'Горное пастбище'],
    ];
    let labels3 = ['', 'Жилой квартал', 'Стадион', 'Городские автобусы', 'Офисное оборудование'];
    const nav = document.createElement('div');
    nav.id = 'guide';
    shell.append(nav);
    nav.innerHTML =
        '<button title="Предыдущий регион" aria-label="Предыдущий регион">‹</button><span></span><button title="Следующий регион" aria-label="Следующий регион">›</button>';
    function current() {
        return slides.findIndex(([i, t]) => i === pick && ((!t && place !== 'Каракол') || t === place));
    }
    function slide(d) {
        stop();
        let index = (current() + d + slides.length) % slides.length;
        let [id, t] = slides[index];
        enter(id, 0, t);
    }
    nav.firstElementChild.onclick = () => slide(-1);
    nav.lastElementChild.onclick = () => slide(1);
    document.addEventListener('keydown', (e) => {
        if (showing && !dialog.open && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
            e.stopImmediatePropagation();
            e.preventDefault();
            slide(e.key === 'ArrowRight' ? 1 : -1);
        }
    }, true);
    function subhead() {
        nav.style.display = cat ? 'none' : 'flex';
        nav.querySelector('span').textContent =
            (place && place !== 'Каракол' ? 'Вид области · ' : '') + (slides[current()]?.[2] || 'Панорама области');
        $('#foot3').textContent = (cat ? labels3[cat] + ' · ' : '') + '3D-иллюстрация';
        target.title = 'Потяните для поворота, прокрутите для приближения';
    }
    const origInfo = $('#info').onclick;
    $('#info').onclick = () => {
        origInfo();
        const box = document.createElement('section');
        box.id = 'credits';
        box.innerHTML =
            '<h3>О трёхмерных видах</h3><p>Ориентиры собраны по фотографиям. Здания, техника и сооружения показывают примеры категорий. Их число и расположение условны. Для Бишкека и Оша приведены городские итоги, для других населённых пунктов — итог соответствующей области.</p><h3>Фотографии для справки</h3>' +
                sources.map(([name, url]) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`).join('');
        $('#body').append(box);
    };
    const norm = (s) => s.replace(/^г\. /, '');
    function drawSummary() {
        subhead();
        let a = DATA[pick], v = a.v;
        let parts = cat === 0
            ? [
                [a.g, 'Ведомств'],
                [a.n, 'Подведомственных'],
            ]
            : cat === 1
                ? [
                    [v[0] + v[1], 'Здания и помещения'],
                    [v[6] + v[7], 'Земельные участки'],
                ]
                : cat === 4
                    ? [
                        [v[4], codes[4].slice(6)],
                        [v[5], 'Офисное и компьютерное'],
                    ]
                    : [
                        [fmt(n(pick, cat)) + ' из ' + fmt(n(pick, 0)), 'В составе имущества'],
                        [pct(n(pick, cat), n(0, cat)), 'Доля по стране'],
                    ];
        shell.style.setProperty('--glint', 'var(--' + cats[cat][1] + ')');
        $('#summary3').innerHTML = `<div class="cap3">${icon('pin')}${norm(a.name)}</div>
 ${place ? '<div class="byreg">' + place + ' · итог по области</div>' : ''}
 <div class="big3">${fmt(n(pick))}</div><div class="cat3">${icon(cats[cat][2])}${cats[cat][0]}</div>
 <div class="parts3">${parts.map(([x, txt]) => '<div><b>' + (typeof x === 'string' ? x : fmt(x)) + '</b>' + txt + '</div>').join('')}</div>`;
    }
    function skyline(big, idx) {
        const colors = ['#65ded0', '#74a7ee', '#ffc166'];
        let towers = Array.from({ length: 3 }, (_, k) => {
            let x = 2 + 10 * k, y = big ? [13, 2, 18][k] : [14, 7, 18][(k + idx) % 3];
            return `<g style="--n:${k}"><path fill="${colors[k]}" d="M${x} ${y}h9v${36 - y}h-9z"/><path fill="#17344b" d="M${x + 2} ${y + 3}h2v${32 - y}h-2zM${x + 5} ${y + 3}h2v${32 - y}h-2z" opacity=".52"/></g>`;
        }).join('');
        return `<svg viewBox="0 0 34 38" class="tinycity">${towers}</svg>`;
    }
    function regions() {
        rows = [];
        $('#towns').replaceChildren();
        stage.classList.toggle('cityfly', pick === 8 || pick === 9);
        stage.classList.toggle('regional', pick > 0 && pick < 8 && labels);
        if (!pick || pick > 7 || !labels)
            return;
        let list = towns.filter((x) => x.region === DATA[pick].name);
        if ([2, 6].includes(pick)) {
            let id = pick === 2 ? 9 : 8;
            list.unshift({ ...DATA[id], name: norm(DATA[id].name), id });
        }
        list.forEach((item, index) => {
            let a = document.createElement('button');
            a.className = 'town' + (item.id ? ' capital' : '');
            a.innerHTML = '<span>' + skyline(item.id, index) + item.name + '</span>';
            a.style.setProperty('--delay', index * 68 + 'ms');
            a.title = item.id ? 'Открыть город в 3D' : '3D-иллюстрация · Статистика по области';
            a.onclick = () => {
                if (item.id)
                    return choose(item.id);
                stop();
                let x = item.x * 1400 - 43, y = (item.y * 799 - 75) * 0.837 + 9;
                move(x, y, 3.45);
                fly = setTimeout(() => enter(pick, cat, item.name), reduce.matches ? 0 : 860);
            };
            $('#towns').append(a);
            rows.push({ a, item, w: a.offsetWidth });
        });
        if (tiny)
            settleTowns();
        townLayout(cam.z * scale, baseX + cam.x - 640 * scale * cam.z, baseY + cam.y - 293 * scale * cam.z);
    }
    const townPoints = (s, ox, oy) => rows.map(({ item }) => [ox + (item.x * 1400 - 43) * s, oy + ((item.y * 799 - 75) * 0.837 + 9) * s]);
    function settleTowns() {
        if (!rows.length)
            return;
        const s = dest.z * scale, points = townPoints(s, baseX + dest.x - 640 * s, baseY + dest.y - 293 * s);
        placeTowns({ points, widths: rows.map(({ w }) => w), blocks, W, H }).forEach((box, i) => {
            rows[i].shift = box && [box[0] - points[i][0], box[1] - points[i][1]];
        });
    }
    function carryTowns(points) {
        rows.forEach(({ a, w, shift }, i) => {
            a.hidden = !shift || Math.abs(dest.z - cam.z) > 0.25;
            if (a.hidden)
                return;
            const [x, y] = points[i], left = x + shift[0], top = y + shift[1], dx = x - left - w / 2, dy = y - top - 18;
            a.style.left = left + 'px';
            a.style.top = top + 'px';
            a.style.setProperty('--len', Math.hypot(dx, dy) + 'px');
            a.style.setProperty('--rot', -Math.atan2(dx, dy) + 'rad');
        });
    }
    function townLayout(s, ox, oy) {
        if (!rows.length)
            return;
        const points = townPoints(s, ox, oy);
        if (tiny)
            return carryTowns(points);
        let boxes = [
            [0, 0, Math.min(W * 0.7, Math.max(268, $('#stats').offsetWidth + 66)), Math.min(190, $('#stats').offsetHeight + 53)],
            [W - 75, 0, W, 237],
            [W - 304, 0, W, 72],
            [W - 180, H - 76, W, H],
        ];
        for (let [i, { a, w }] of rows.entries()) {
            let [x, y] = points[i];
            a.hidden = x < 3 || x > W - 3 || y < 8 || y > H - 3;
            if (a.hidden)
                continue;
            let left, top, best = 1e8;
            for (let d of [-52, 16, -96, 59, -139, 95, -183, 144])
                for (let shift of [0, -0.42, 0.42, -0.85, 0.85, -1.26, 1.26]) {
                    let l = clamp(x - w / 2 + w * shift, 5, W - w - 5), t = y + d;
                    if (t < 3 || t > H - 42)
                        continue;
                    let score = Math.abs(d + 18) + Math.abs(l + w / 2 - x) * 0.87 + (d > 0 ? 9 : 0);
                    if (boxes.some(([L, T, R, B]) => l < R + 6 && l + w > L - 6 && t < B + 6 && t + 36 > T - 6))
                        score += 10000;
                    for (let [u, v] of points)
                        if (u > l - 10 && u < l + w + 10 && v > t - 10 && v < t + 46)
                            score += 1000;
                    if (score < best) {
                        left = l;
                        top = t;
                        best = score;
                    }
                }
            if (best >= 10000) {
                a.hidden = true;
                continue;
            }
            boxes.push([left, top, left + w, top + 36]);
            a.style.left = left + 'px';
            a.style.top = top + 'px';
            let dx = x - left - w / 2, dy = y - top - 18;
            a.style.setProperty('--len', Math.hypot(dx, dy) + 'px');
            a.style.setProperty('--rot', -Math.atan2(dx, dy) + 'rad');
        }
    }
    function move(x, y, z) {
        camera(z, (640 - x) * scale * z, (293 - y) * scale * z);
    }
    function focus(i) {
        if (i > 0 && i <= 9) {
            let [x, y] = locs[i];
            move(x, y, i > 7 ? 3.25 : small ? 2.55 : i === 4 ? 2.27 : 2.04);
        }
        else
            camera(1, 0, 0);
    }
    function mode() {
        stage.classList.toggle('theatre', showing);
        shell.inert = !showing;
        for (let b of [tab, $('#relief'), $('#density')]) {
            let on = b === tab ? showing : !showing && (b.id === 'density') === heat;
            b.classList.toggle('on', on);
            b.setAttribute('aria-pressed', on);
        }
    }
    function update() {
        basicUpdate();
        regions();
        mode();
    }
    function init() {
        if (player || error)
            return;
        if (!window.THREE || !window.makeTheatre || !window.WebGLRenderingContext) {
            error = true;
            return;
        }
        try {
            player = window.makeTheatre(target, { clamp, reduce, stop, heights });
        }
        catch (err) {
            console.error(err);
            error = true;
            tab.title = 'Для 3D нужен WebGL 2';
        }
    }
    function enter(id, k, town = '') {
        init();
        if (!player) {
            stop();
            pick = id;
            cat = k;
            update();
            return panel('3D недоступно', '<p>Для объёмных сцен включите аппаратное ускорение браузера с WebGL 2. Карта и данные доступны в обычном режиме.</p>');
        }
        clearTimeout(fly);
        clearTimeout(swap);
        let prev = showing;
        if (!prev) {
            let [x, y] = locs[id] || [640, 293];
            let sx = baseX + cam.x + (x - 640) * scale * cam.z, sy = baseY + cam.y + (y - 293) * scale * cam.z;
            let port = W / H < 1.22 || W < 670;
            shell.style.setProperty('--tx', clamp(sx - W * (port ? 0.5 : 0.602), -W * 0.33, W * 0.33) + 'px');
            shell.style.setProperty('--ty', clamp(sy - H * (port ? 0.61 : 0.48), -H * 0.34, H * 0.34) + 'px');
        }
        showing = true;
        pick = id;
        cat = k;
        place = town;
        update();
        if (prev)
            shell.classList.add('change');
        const reveal = () => {
            drawSummary();
            player.show(k, place === 'Каракол' ? 10 : id);
            shell.classList.remove('change');
        };
        if (prev && !reduce.matches)
            swap = setTimeout(reveal, 260);
        else
            reveal();
    }
    function leave() {
        clearTimeout(fly);
        clearTimeout(swap);
        showing = false;
        mode();
        shell.classList.remove('change');
        place = '';
        swap = setTimeout(() => player?.hide(), reduce.matches ? 0 : 540);
    }
    function choose(i, auto = false) {
        if (showing)
            leave();
        if (!auto)
            stop();
        clearTimeout(fly);
        over = 0;
        pick = i;
        update();
        focus(i);
        if (i === 8 || i === 9) {
            init();
            fly = setTimeout(() => enter(i, cat), reduce.matches ? 0 : 830);
        }
    }
    for (let k of ['pointerdown', 'pointermove', 'pointerup', 'click', 'wheel'])
        shell.addEventListener(k, (e) => e.stopPropagation());
    $('#backmap').onclick = () => {
        stop();
        leave();
        if (pick >= 8)
            pick = 0;
        update();
        focus(pick);
    };
    tab.onclick = () => {
        stop();
        if (!showing)
            enter(pick, cat);
        else
            $('#backmap').click();
    };
    for (let id of ['relief', 'density']) {
        $('#' + id).onclick = () => {
            stop();
            if (showing) {
                leave();
                if (pick > 7)
                    pick = 0;
                focus(pick);
            }
            heat = id === 'density';
            update();
        };
    }
    $('.filters').onclick = (e) => {
        let b = e.target.closest('button');
        if (!b)
            return;
        stop();
        let k = +b.dataset.cat;
        if (showing || (!heat && k > 0 && !error))
            enter(pick, k, place);
        else {
            cat = k;
            update();
        }
        if (!e.detail)
            $$('.tab')[cat].focus();
    };
    const script = [
        [
            2140,
            () => {
                setLight(false);
                cat = 0;
                heat = false;
                labels = true;
                $('#show').classList.remove('active');
                choose(0, true);
            },
        ],
        [2300, () => setLight(true)],
        [
            1940,
            () => {
                setLight(false);
                choose(6, true);
            },
        ],
        [5760, () => choose(8, true)],
        [3550, () => enter(8, 2)],
        [3680, () => enter(8, 3)],
        [3250, () => enter(8, 4)],
        [
            1770,
            () => {
                cat = 0;
                choose(6, true);
            },
        ],
        [3460, () => enter(6, 0)],
        [3580, () => enter(5, 0)],
        [3290, () => enter(5, 0, 'Каракол')],
        [3410, () => enter(7, 0)],
        [2000, () => choose(2, true)],
        [4920, () => choose(9, true)],
        [3350, () => enter(2, 0)],
        [3490, () => enter(1, 0)],
        [3180, () => enter(4, 0)],
        [3690, () => enter(3, 0)],
        [
            1820,
            () => {
                cat = 0;
                choose(0, true);
            },
        ],
    ];
    let until = 0, remaining = 0;
    function tourUI() {
        playBtn.innerHTML = icon(tour ? 'pause' : 'play') + '<span>' + (tour ? 'Пауза' : paused ? 'Дальше' : 'Автопоказ') + '</span>';
        playBtn.title = tour ? 'Приостановить показ' : paused ? 'Продолжить' : 'Автопоказ 3D';
        playBtn.setAttribute('aria-label', playBtn.title);
        playBtn.classList.toggle('run', !!tour);
    }
    function stop() {
        clearTimeout(timer);
        clearTimeout(fly);
        cue = -1;
        tour = 0;
        paused = false;
        tourUI();
    }
    function schedule(ms) {
        until = performance.now() + ms;
        playBtn.style.setProperty('--duration', ms + 'ms');
        playBtn.classList.remove('run');
        void playBtn.offsetWidth;
        tourUI();
        timer = setTimeout(next, ms);
    }
    function next() {
        if (++cue === script.length)
            return stop();
        tour = 1;
        let [ms, action] = script[cue];
        action();
        if (tour)
            schedule(ms);
    }
    playBtn.onclick = () => {
        if (tour) {
            clearTimeout(timer);
            remaining = Math.max(1, until - performance.now());
            paused = true;
            tour = 0;
            tourUI();
            return;
        }
        if (paused) {
            paused = false;
            tour = 1;
            schedule(remaining);
            return;
        }
        stop();
        next();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(stage);
    resize();
    tourUI();
    update();
    const prepare = setTimeout(() => {
        init();
        if (player) {
            player.prepare(0);
            player.prepare(4);
        }
    }, 490);
    return () => {
        stop();
        clearTimeout(prepare);
        clearTimeout(swap);
        cancelAnimationFrame(raf);
        observer.disconnect();
        player?.dispose();
    };
};
