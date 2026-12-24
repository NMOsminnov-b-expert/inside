"use strict";
(() => {
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const overlap = (a, b, gap = 0) => a[0] < b[2] + gap && a[2] > b[0] - gap && a[1] < b[3] + gap && a[3] > b[1] - gap;
    const inside = ([x, y], box, gap = 0) => x > box[0] - gap && x < box[2] + gap && y > box[1] - gap && y < box[3] + gap;
    const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const cross = ([a, b], [c, d]) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
    const through = (line, box) => {
        const [l, t, r, b] = box;
        return line.some((p) => inside(p, box)) || cross(line, [[l, t], [r, b]]) || cross(line, [[l, b], [r, t]]);
    };
    function edge([x, y], [l, t, r, b], inset = 10) {
        if (y > t && y < b)
            return [x > (l + r) / 2 ? r : l, clamp(y, t + inset, b - inset)];
        return [clamp(x, l + inset, r - inset), y <= t ? t : b];
    }
    function spread(want, widths, W, gap = 8, pad = 6) {
        const at = [];
        want.forEach((x, i) => {
            at[i] = Math.max(x, i ? at[i - 1] + (widths[i - 1] + widths[i]) / 2 + gap : widths[0] / 2 + pad);
        });
        for (let i = at.length - 1; i >= 0; i--) {
            const last = i === at.length - 1;
            at[i] = Math.min(at[i], last ? W - pad - widths[i] / 2 : at[i + 1] - (widths[i + 1] + widths[i]) / 2 - gap);
        }
        return at;
    }
    function placeTowns({ points, widths, blocks, W, H, height = 36 }) {
        const options = points.map((p, i) => {
            const w = widths[i], list = [];
            if (p[0] < 3 || p[0] > W - 3 || p[1] < 8 || p[1] > H - 3)
                return list;
            for (const d of [-52, -18, 16, -96, 59, -139, 95, -183, 144])
                for (const shift of [0, -0.42, 0.42, -0.7, 0.7, -0.9, 0.9, -1.26, 1.26]) {
                    const l = clamp(p[0] - w / 2 + w * shift, 5, W - w - 5), t = p[1] + d, box = [l, t, l + w, t + height];
                    if (t < 3 || t > H - height - 6 || blocks.some((b) => overlap(box, b, 6)))
                        continue;
                    const line = [p, edge(p, box)];
                    let cost = Math.abs(d + 18) + Math.abs(l + w / 2 - p[0]) * 0.87 + (d > 0 ? 9 : 0);
                    if (inside(p, box, 6))
                        cost += 1000;
                    points.forEach((q, k) => { if (k !== i && inside(q, box, 10))
                        cost += 1000; });
                    if (blocks.some((b) => through(line, b)))
                        cost += 4000;
                    list.push({ box, line, cost });
                }
            return list.sort((a, b) => a.cost - b.cost);
        });
        const order = points.map((_, i) => i).filter((i) => options[i].length).sort((a, b) => options[a].length - options[b].length);
        const rest = order.map((_, k) => order.slice(k + 1).reduce((s, i) => s + options[i][0].cost, 0));
        const chosen = [];
        let best = Infinity, answer = [], steps = 0;
        const clash = (a, b) => {
            if (overlap(a.box, b.box, 6))
                return 20000;
            return (cross(a.line, b.line) ? 4000 : 0) + (through(a.line, b.box) ? 4000 : 0) + (through(b.line, a.box) ? 4000 : 0);
        };
        (function next(depth, sum) {
            if (depth === order.length) {
                best = sum;
                answer = chosen.slice();
                return;
            }
            for (const o of options[order[depth]]) {
                if (sum + o.cost + rest[depth] >= best || ++steps > 40000)
                    return;
                const total = chosen.slice(0, depth).reduce((s, c) => s + clash(c, o), sum + o.cost);
                if (total + rest[depth] >= best)
                    continue;
                chosen[depth] = o;
                next(depth + 1, total);
            }
        })(0, 0);
        const placed = points.map(() => null);
        order.forEach((i, k) => {
            const o = answer[k];
            if (o && !answer.slice(0, k).some((c) => overlap(c.box, o.box)))
                placed[i] = o.box;
        });
        return placed;
    }
    window.reliefLabels = { edge, spread, placeTowns };
})();
