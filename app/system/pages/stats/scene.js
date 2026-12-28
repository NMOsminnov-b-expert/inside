import { paintOne } from '../../kernel/pdfRender.js';
const SCAN_MS = 3600;
const KIND_TP = 14000, KIND_STS = 14016;
const MODES = {
    overview: { scene: 'doc' },
    estate: { scene: 'doc', kinds: [KIND_TP] },
    vehicle: { scene: 'doc', kinds: [KIND_STS], limit: 1 },
    mechanisms: { scene: 'equip' },
    institutions: { scene: 'buildings' },
    docs: { scene: 'files' },
    inventories: { scene: 'sheets' },
};
const FILE_BADGE = { pdf: ['PDF', '#ff5a5a'], xls: ['XLS', '#2fbf71'], doc: ['DOC', '#4a8cff'], img: ['JPG', '#ffb547'], csv: ['CSV', '#2fbf71'], other: ['FILE', '#9fb6d0'] };
function badgeOf(f) {
    const n = (f.name || '').toLowerCase(), ty = f.type || '';
    if (ty.includes('pdf') || n.endsWith('.pdf'))
        return FILE_BADGE.pdf;
    if (ty.includes('sheet') || ty.includes('excel') || /\.xlsx?$/.test(n))
        return FILE_BADGE.xls;
    if (ty.includes('word') || /\.docx?$/.test(n))
        return FILE_BADGE.doc;
    if (ty.startsWith('image') || /\.(jpe?g|png)$/.test(n))
        return FILE_BADGE.img;
    if (n.endsWith('.csv'))
        return FILE_BADGE.csv;
    return FILE_BADGE.other;
}
export function startScene(canvas, accentOf, data = {}, tr = (k) => k) {
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const samples = data.samples || {};
    let W = 0, H = 0, dpr = 1, raf = 0, mode = MODES.overview, t0 = performance.now();
    const parts = [];
    const pages = (data.scans || []).map((s) => {
        const fields = (s.fields || []).slice(0, 4).map((f) => [tr('pages.stats.field.' + f.key), f.value.length > 34 ? f.value.slice(0, 33) + '…' : f.value]);
        const p = { kindId: s.kind_id, kind: s.kind, fields, ok: false, img: null };
        if (s.content_type === 'application/pdf') {
            const c = document.createElement('canvas');
            c.dataset.pdfUrl = s.url;
            c.dataset.pdfSrc = '1';
            c.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px';
            document.body.appendChild(c);
            p.img = c;
            paintOne(c, 1, 900).then(() => { p.ok = c.width > 300; }, () => { });
        }
        else {
            const img = new Image();
            img.decoding = 'async';
            img.src = s.url;
            img.onload = () => { p.ok = true; };
            p.img = img;
        }
        return p;
    });
    function size() {
        dpr = Math.min(2, window.devicePixelRatio || 1);
        W = canvas.clientWidth;
        H = canvas.clientHeight;
        canvas.width = W * dpr;
        canvas.height = H * dpr;
    }
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const rgba = (hex, a) => {
        const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex) || [0, '4a', 'a3', 'ff'];
        return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
    };
    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
    const clip = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');
    const font = (w, px) => { ctx.font = `${w} ${px}px -apple-system, "Segoe UI", sans-serif`; };
    function tag(x, y, text, acc, a = 1) {
        ctx.globalAlpha = a;
        font(600, 12);
        const tw = ctx.measureText(text).width + 24;
        rr(x, y, tw, 24, 12);
        ctx.fillStyle = 'rgba(10,16,26,.82)';
        ctx.fill();
        ctx.strokeStyle = rgba(acc, 0.6);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = acc;
        ctx.beginPath();
        ctx.arc(x + 11, y + 12, 3, 0, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(242,246,251,.92)';
        ctx.fillText(text, x + 19, y + 16);
        ctx.globalAlpha = 1;
        return tw;
    }
    function floor(alpha = 1) {
        for (let r = 0; r < 9; r++) {
            const y = H * 0.66 + r * r * 4, s = 0.4 + r * 0.12;
            for (let c = -16; c <= 16; c++) {
                ctx.fillStyle = `rgba(255,255,255,${(0.03 + r * 0.008) * alpha})`;
                ctx.fillRect(W * 0.5 + c * 26 * s, y, 1.6 * s, 1.6 * s);
            }
        }
    }
    function spark(x, y, acc) {
        for (let n = 0; n < 10; n++)
            parts.push({ x, y, vx: -(2 + Math.random() * 3), vy: (Math.random() - 0.5) * 1.6, life: 1, acc });
    }
    function drawParts() {
        for (let i = parts.length - 1; i >= 0; i--) {
            const p = parts[i];
            p.x += p.vx * 1.6;
            p.y += p.vy;
            p.vx *= 1.02;
            p.life -= 0.012;
            if (p.life <= 0 || p.x < 0) {
                parts.splice(i, 1);
                continue;
            }
            ctx.fillStyle = rgba(p.acc, p.life * 0.9);
            ctx.fillRect(p.x, p.y, 2 + p.life * 3, 2);
        }
    }
    function sceneDoc(t, acc) {
        const pool = pages.filter((p) => !mode.kinds || mode.kinds.includes(p.kindId)).slice(0, mode.limit || 9);
        const ready = pool.filter((p) => p.ok);
        const page = ready.length ? ready[Math.floor(t / SCAN_MS) % ready.length] : null;
        floor();
        const pw = Math.min(W * 0.46, H * 0.56), ph = pw * (page && page.kindId === KIND_STS ? 0.78 : 1.3);
        const px = W * 0.5 - pw / 2, py = H * 0.47 - ph / 2 + Math.sin(t / 1400) * 5;
        const cycle = (t % SCAN_MS) / SCAN_MS, beam = reduced ? 0.7 : cycle;
        const pad = pw * 0.09, lh = (ph - pad * 2) / 16;
        ctx.save();
        ctx.translate(px + pw / 2, py + ph / 2);
        ctx.rotate(-0.05);
        ctx.translate(-pw / 2, -ph / 2);
        ctx.shadowColor = rgba(acc, 0.35);
        ctx.shadowBlur = 40;
        rr(0, 0, pw, ph, 10);
        ctx.fillStyle = 'rgba(16,24,36,.85)';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
        if (page) {
            const { img } = page, nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
            const k = Math.max(pw / nw, ph / nh), iw = nw * k, ih = nh * k, ix = (pw - iw) / 2, iy = page.kindId === KIND_STS ? (ph - ih) / 2 : 0;
            ctx.save();
            rr(0, 0, pw, ph, 10);
            ctx.clip();
            ctx.globalAlpha = 0.3;
            ctx.drawImage(img, ix, iy, iw, ih);
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.rect(0, 0, pw, beam * ph);
            ctx.clip();
            ctx.drawImage(img, ix, iy, iw, ih);
            ctx.globalCompositeOperation = 'color';
            ctx.fillStyle = rgba(acc, 0.3);
            ctx.fillRect(0, 0, pw, ph);
            ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
        }
        else {
            [0.55, 0.9, 0.7, 0.95, 0.6, 0.85, 0.75, 0.92, 0.5, 0.8, 0.88, 0.66, 0.78].forEach((wf, i) => {
                const y = pad + i * lh * 1.15;
                rr(pad, y, (pw - pad * 2) * wf, Math.max(3, lh * 0.32), 2);
                ctx.fillStyle = beam * ph > y ? rgba(acc, 0.55) : 'rgba(255,255,255,.12)';
                ctx.fill();
            });
        }
        if (!reduced) {
            const by = beam * ph, g = ctx.createLinearGradient(0, by - 60, 0, by + 6);
            g.addColorStop(0, rgba(acc, 0));
            g.addColorStop(1, rgba(acc, 0.28));
            ctx.fillStyle = g;
            ctx.fillRect(0, Math.max(0, by - 60), pw, Math.min(66, by + 6));
            ctx.fillStyle = acc;
            ctx.shadowColor = acc;
            ctx.shadowBlur = 18;
            ctx.fillRect(-10, by - 1, pw + 20, 2);
            ctx.shadowBlur = 0;
        }
        ctx.restore();
        if (page?.kind)
            tag(px, py + ph + 14, page.kind, acc);
        (page ? page.fields : []).forEach(([k, v], f) => {
            const y = ph * (0.12 + f * 0.2), passed = beam * ph - y;
            if (passed < 0 && !reduced)
                return;
            const a = reduced ? 1 : Math.min(1, passed / 120) * (cycle > 0.92 ? (1 - cycle) / 0.08 : 1);
            tag(px + pw + 18, py + y - 12, `${k}  ${v}`, acc, a);
            if (!reduced && passed > 0 && passed < 8)
                spark(px + pad, py + y, acc);
        });
        const vf = 18 + Math.sin(t / 500) * 3, m = 26;
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = 2;
        [[px - m, py - m, 1, 1], [px + pw + m, py - m, -1, 1], [px - m, py + ph + m, 1, -1], [px + pw + m, py + ph + m, -1, -1]].forEach(([x, y, sx, sy]) => {
            ctx.beginPath();
            ctx.moveTo(x, y + vf * sy);
            ctx.lineTo(x, y);
            ctx.lineTo(x + vf * sx, y);
            ctx.stroke();
        });
        if (!reduced) {
            const shot = (t % (SCAN_MS * 2)) / (SCAN_MS * 2);
            if (shot < 0.06) {
                ctx.fillStyle = `rgba(255,255,255,${0.16 * (1 - shot / 0.06)})`;
                ctx.fillRect(px - m, py - m, pw + m * 2, ph + m * 2);
            }
            ctx.fillStyle = shot < 0.5 ? '#ff5a5a' : 'rgba(255,90,90,.35)';
            ctx.beginPath();
            ctx.arc(px - m + 8, py - m - 12, 4, 0, 7);
            ctx.fill();
            font(600, 11);
            ctx.fillStyle = 'rgba(255,255,255,.6)';
            ctx.fillText('SCAN · OCR', px - m + 18, py - m - 8);
        }
    }
    const ICONS = ['monitor', 'printer', 'chair', 'box', 'ac'];
    function equipIcon(kind, x, y, s, col) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.fillStyle = 'rgba(16,24,36,.9)';
        ctx.beginPath();
        if (kind === 'monitor') {
            ctx.roundRect(x - s, y - s * 0.75, s * 2, s * 1.3, 6);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x, y + s * 0.55);
            ctx.lineTo(x, y + s * 0.85);
            ctx.moveTo(x - s * 0.4, y + s * 0.85);
            ctx.lineTo(x + s * 0.4, y + s * 0.85);
            ctx.stroke();
        }
        else if (kind === 'printer') {
            ctx.roundRect(x - s, y - s * 0.3, s * 2, s * 0.9, 6);
            ctx.fill();
            ctx.stroke();
            ctx.strokeRect(x - s * 0.6, y - s * 0.8, s * 1.2, s * 0.5);
            ctx.strokeRect(x - s * 0.6, y + s * 0.6, s * 1.2, s * 0.35);
        }
        else if (kind === 'chair') {
            ctx.moveTo(x - s * 0.6, y - s);
            ctx.lineTo(x - s * 0.6, y + s * 0.9);
            ctx.moveTo(x - s * 0.6, y + s * 0.1);
            ctx.lineTo(x + s * 0.6, y + s * 0.1);
            ctx.lineTo(x + s * 0.6, y + s * 0.9);
            ctx.stroke();
        }
        else if (kind === 'ac') {
            ctx.roundRect(x - s * 1.2, y - s * 0.45, s * 2.4, s * 0.9, 10);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            for (let i = 0; i < 4; i++) {
                ctx.moveTo(x - s + i * s * 0.6, y + s * 0.15);
                ctx.lineTo(x - s + i * s * 0.6 + s * 0.3, y + s * 0.15);
            }
            ctx.stroke();
        }
        else {
            ctx.roundRect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6, 6);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x - s * 0.8, y - s * 0.2);
            ctx.lineTo(x + s * 0.8, y - s * 0.2);
            ctx.stroke();
        }
    }
    function sceneEquip(t, acc) {
        const names = samples.items && samples.items.length ? samples.items : ['Оборудование'];
        const belt = H * 0.62, gate = W * 0.5, speed = 0.09, gap = 230, n = Math.ceil(W / gap) + 2;
        floor(0.6);
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        ctx.fillRect(0, belt + 36, W, 3);
        ctx.strokeStyle = rgba(acc, 0.8);
        ctx.lineWidth = 3;
        rr(gate - 90, belt - 130, 180, 170, 14);
        ctx.stroke();
        const sweep = belt - 120 + ((t / 8) % 150);
        ctx.fillStyle = acc;
        ctx.shadowColor = acc;
        ctx.shadowBlur = 16;
        ctx.fillRect(gate - 84, sweep, 168, 2);
        ctx.shadowBlur = 0;
        const shift = (t * speed) % gap;
        for (let i = 0; i < n; i++) {
            const x = W + 60 - i * gap + shift - gap, idx = Math.floor(t * speed / gap) + i;
            if (x < -80 || x > W + 80)
                continue;
            const scanned = x < gate;
            equipIcon(ICONS[idx % ICONS.length], x, belt - 30, 38, scanned ? acc : 'rgba(255,255,255,.4)');
            if (scanned) {
                const a = Math.min(1, (gate - x) / 80);
                tag(x - 60, belt + 52, clip(names[idx % names.length], 28), acc, a * Math.min(1, x / 140));
                font(700, 11);
                ctx.fillStyle = rgba(acc, a * 0.9);
                ctx.fillText(`${tr('pages.stats.invNo')} ${String(1380000 + (idx * 7919) % 99999).padStart(8, '0')}`, x - 58, belt - 86);
            }
            if (!reduced && Math.abs(x - gate) < speed * 20)
                spark(x, belt - 30, acc);
        }
    }
    function sceneBuildings(t, acc) {
        const names = samples.institutions && samples.institutions.length ? samples.institutions : ['Учреждение'];
        floor();
        const speed = 0.05, gap = 260, beamX = W * 0.5;
        ctx.fillStyle = rgba(acc, 0.12);
        ctx.fillRect(beamX - 40, 0, 80, H);
        ctx.fillStyle = acc;
        ctx.shadowColor = acc;
        ctx.shadowBlur = 20;
        ctx.fillRect(beamX - 1, H * 0.08, 2, H * 0.8);
        ctx.shadowBlur = 0;
        const shift = (t * speed) % gap, n = Math.ceil(W / gap) + 2;
        for (let i = 0; i < n; i++) {
            const idx = Math.floor(t * speed / gap) + i;
            const x = W + 40 - i * gap + shift - gap, base = H * 0.66;
            if (x < -160 || x > W + 160)
                continue;
            const floors = 3 + (idx * 5) % 6, bw = 110, bh = floors * 26, dx = 34, dy = 20;
            const y = base - bh - 40 + Math.sin(t / 900 + idx) * 8;
            const scanned = x + bw / 2 < beamX;
            const col = scanned ? acc : 'rgba(255,255,255,.35)';
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = col;
            ctx.fillStyle = scanned ? rgba(acc, 0.16) : 'rgba(16,24,36,.6)';
            ctx.beginPath();
            ctx.rect(x, y, bw, bh);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + dx, y - dy);
            ctx.lineTo(x + bw + dx, y - dy);
            ctx.lineTo(x + bw, y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x + bw, y);
            ctx.lineTo(x + bw + dx, y - dy);
            ctx.lineTo(x + bw + dx, y + bh - dy);
            ctx.lineTo(x + bw, y + bh);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            for (let r = 0; r < floors; r++)
                for (let c = 0; c < 4; c++) {
                    ctx.fillStyle = scanned && (r + c + idx) % 3 ? rgba(acc, 0.7) : 'rgba(255,255,255,.12)';
                    ctx.fillRect(x + 12 + c * 24, y + 8 + r * 26, 12, 12);
                }
            if (scanned)
                tag(x - 10, y - dy - 36, clip(names[idx % names.length], 30), acc, Math.min(1, (beamX - x - bw / 2) / 90) * Math.min(1, (x + 120) / 160));
            if (!reduced && Math.abs(x + bw / 2 - beamX) < speed * 20)
                spark(x + bw / 2, y + bh / 2, acc);
        }
    }
    function sceneFiles(t, acc) {
        const files = samples.files && samples.files.length ? samples.files : [{ name: 'document.pdf' }];
        floor(0.6);
        const speed = 0.07, gap = 190, beamX = W * 0.5, base = H * 0.5;
        ctx.fillStyle = rgba(acc, 0.1);
        ctx.fillRect(beamX - 40, 0, 80, H);
        ctx.fillStyle = acc;
        ctx.shadowColor = acc;
        ctx.shadowBlur = 20;
        ctx.fillRect(beamX - 1, H * 0.1, 2, H * 0.78);
        ctx.shadowBlur = 0;
        const shift = (t * speed) % gap, n = Math.ceil(W / gap) + 2;
        for (let i = 0; i < n; i++) {
            const idx = Math.floor(t * speed / gap) + i, f = files[idx % files.length];
            const [label, col] = badgeOf(f);
            const x = W + 40 - i * gap + shift - gap, fw = 130, fh = 168;
            const y = base - fh / 2 + Math.sin(t / 900 + idx * 1.3) * 14 + ((idx % 3) - 1) * 26;
            if (x < -fw - 40 || x > W + 40)
                continue;
            const done = x + fw / 2 < beamX;
            ctx.save();
            ctx.translate(x + fw / 2, y + fh / 2);
            ctx.rotate(Math.sin(idx * 2.1) * 0.07);
            ctx.translate(-fw / 2, -fh / 2);
            if (done) {
                ctx.shadowColor = rgba(col, 0.6);
                ctx.shadowBlur = 24;
            }
            ctx.beginPath();
            ctx.moveTo(0, 8);
            ctx.quadraticCurveTo(0, 0, 8, 0);
            ctx.lineTo(fw - 26, 0);
            ctx.lineTo(fw, 26);
            ctx.lineTo(fw, fh - 8);
            ctx.quadraticCurveTo(fw, fh, fw - 8, fh);
            ctx.lineTo(8, fh);
            ctx.quadraticCurveTo(0, fh, 0, fh - 8);
            ctx.closePath();
            ctx.fillStyle = 'rgba(14,22,34,.94)';
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = done ? rgba(col, 0.8) : 'rgba(255,255,255,.16)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(fw - 26, 0);
            ctx.lineTo(fw - 26, 26);
            ctx.lineTo(fw, 26);
            ctx.fillStyle = 'rgba(255,255,255,.1)';
            ctx.fill();
            for (let r = 0; r < 6; r++) {
                if (label === 'XLS' || label === 'CSV')
                    for (let c = 0; c < 3; c++) {
                        ctx.fillStyle = done ? rgba(col, 0.35) : 'rgba(255,255,255,.09)';
                        ctx.fillRect(12 + c * 36, 40 + r * 14, 30, 9);
                    }
                else if (label === 'JPG') {
                    if (r === 0) {
                        ctx.fillStyle = done ? rgba(col, 0.3) : 'rgba(255,255,255,.08)';
                        ctx.fillRect(12, 36, fw - 24, 70);
                    }
                }
                else {
                    ctx.fillStyle = done ? rgba(col, 0.4) : 'rgba(255,255,255,.1)';
                    ctx.fillRect(12, 40 + r * 13, (fw - 24) * (0.55 + ((r * 37 + idx) % 40) / 100), 6);
                }
            }
            rr(12, fh - 50, 44, 22, 5);
            ctx.fillStyle = col;
            ctx.fill();
            font(800, 11);
            ctx.fillStyle = '#fff';
            ctx.textAlign = 'center';
            ctx.fillText(label, 34, fh - 35);
            ctx.textAlign = 'left';
            font(600, 10);
            ctx.fillStyle = 'rgba(242,246,251,.8)';
            ctx.fillText(clip(f.name, 20), 12, fh - 12);
            ctx.restore();
            if (done) {
                const a = Math.min(1, (beamX - x - fw / 2) / 70) * Math.min(1, (x + fw) / 140);
                ctx.globalAlpha = a;
                ctx.fillStyle = col;
                ctx.beginPath();
                ctx.arc(x + fw - 4, y + 4, 11, 0, 7);
                ctx.fill();
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.moveTo(x + fw - 9, y + 4);
                ctx.lineTo(x + fw - 5, y + 8);
                ctx.lineTo(x + fw + 2, y);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }
            if (!reduced && Math.abs(x + fw / 2 - beamX) < speed * 20)
                spark(x + fw / 2, y + fh / 2, col);
        }
    }
    function sceneSheets(t) {
        const names = samples.inventories && samples.inventories.length ? samples.inventories : ['Опись.xlsx'];
        floor(0.6);
        const green = '#2fbf71', speed = 0.06, gap = 300, scanX = W * 0.5;
        ctx.fillStyle = green;
        ctx.shadowColor = green;
        ctx.shadowBlur = 18;
        ctx.fillRect(scanX - 1, H * 0.1, 2, H * 0.75);
        ctx.shadowBlur = 0;
        const shift = (t * speed) % gap, n = Math.ceil(W / gap) + 2;
        for (let i = 0; i < n; i++) {
            const idx = Math.floor(t * speed / gap) + i;
            const x = W + 40 - i * gap + shift - gap, sw = 230, sh = 290;
            const y = H * 0.42 - sh / 2 + Math.sin(t / 1100 + idx * 1.7) * 26 + ((idx % 3) - 1) * 40;
            if (x < -sw - 40 || x > W + 40)
                continue;
            ctx.save();
            ctx.translate(x + sw / 2, y + sh / 2);
            ctx.rotate(Math.sin(idx) * 0.08);
            ctx.translate(-sw / 2, -sh / 2);
            rr(0, 0, sw, sh, 10);
            ctx.fillStyle = 'rgba(14,22,34,.92)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,.14)';
            ctx.stroke();
            rr(0, 0, sw, 30, 10);
            ctx.fillStyle = green;
            ctx.fill();
            ctx.fillRect(0, 20, sw, 10);
            font(800, 11);
            ctx.fillStyle = '#fff';
            ctx.fillText('XLSX', 10, 19);
            font(600, 10);
            ctx.fillText(clip(names[idx % names.length], 28), 48, 19);
            const read = Math.max(0, Math.min(1, (scanX - x) / sw));
            for (let r = 0; r < 12; r++)
                for (let c = 0; c < 4; c++) {
                    const cx = 8 + c * 55, cy = 40 + r * 20;
                    ctx.fillStyle = cx / sw < read ? rgba(green, r % 2 ? 0.55 : 0.35) : 'rgba(255,255,255,.08)';
                    ctx.fillRect(cx, cy, c === 0 ? 30 : 48, 12);
                }
            ctx.restore();
            if (read > 0.2)
                tag(x, y - 34, tr('pages.stats.positions', { n: 120 + (idx * 37) % 400 }), green, Math.min(1, read * 2) * Math.min(1, (x + sw) / 200));
            if (!reduced && Math.abs(x + sw * 0.5 - scanX) < speed * 20)
                spark(x + sw / 2, y + sh / 2, green);
        }
    }
    const SCENES = { doc: sceneDoc, equip: sceneEquip, buildings: sceneBuildings, files: sceneFiles, sheets: sceneSheets };
    function frame(now) {
        const acc = accentOf() || '#4aa3ff';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        SCENES[mode.scene](reduced ? 2400 : now - t0, acc);
        drawParts();
        if (!reduced)
            raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return {
        setMode: (key) => {
            mode = MODES[key] || MODES.overview;
            t0 = performance.now();
            parts.length = 0;
            if (reduced)
                raf = requestAnimationFrame(frame);
        },
        stop: () => {
            cancelAnimationFrame(raf);
            ro.disconnect();
            pages.forEach((p) => { if (p.img instanceof HTMLCanvasElement)
                p.img.remove(); });
        },
    };
}
