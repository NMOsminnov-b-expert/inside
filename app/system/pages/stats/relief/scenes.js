"use strict";
window.makeTheatre = function makeTheatre(el, { clamp, reduce, stop, heights }) {
    const T = window.THREE, PI = Math.PI, sin = Math.sin, cos = Math.cos;
    let device = matchMedia('(pointer:coarse)').matches;
    let rend = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    rend.setPixelRatio(Math.min(device ? 1.4 : 1.65, devicePixelRatio));
    rend.shadowMap.enabled = true;
    rend.shadowMap.type = T.PCFSoftShadowMap;
    el.append(rend.domElement);
    const world = new T.Scene(), cam3 = new T.PerspectiveCamera(32, 1, 0.3, 180);
    const hemi = new T.HemisphereLight(0xe2eeff, 0xbdb3a2, 1.46), sun = new T.DirectionalLight(0xffe7c8, 2.49), rim = new T.DirectionalLight(0xa6c9ef, 1.36);
    sun.position.set(-15, 26, 14);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 20, bottom: -17, near: 0.1, far: 65 });
    sun.shadow.mapSize.setScalar(device ? 1024 : 2048);
    sun.shadow.normalBias = 0.024;
    sun.shadow.bias = -0.00024;
    rim.position.set(3, 9, -16);
    world.add(hemi, sun, rim);
    let seed = 437;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let mats = new Map(), motions = [], root, kind, ink = '#28435b', cream = '#f6ecd9', glass = '#244560', gold = '#ffba46', cyan = '#42f4eb', ice = '#acd7eb', asphalt = '#303c52';
    const Group = (p, x = 0, y = 0, z = 0) => {
        let g = new T.Group();
        g.position.set(x, y, z);
        p.add(g);
        return g;
    };
    function moving(p, x, y, z, cb) {
        let g = Group(p, x, y, z);
        g.userData.live = true;
        motions.push((t, s) => cb(g, t, s));
        return g;
    }
    function mat(color, lit = false) {
        if (typeof color !== 'string')
            return color;
        let k = color + lit;
        if (!mats.has(k))
            mats.set(k, lit ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color, flatShading: true }));
        return mats.get(k);
    }
    let cube = new T.BoxGeometry(), round = new T.CylinderGeometry(0.5, 0.5, 1, 20), ball = new T.IcosahedronGeometry(0.5, 1), cone = new T.CylinderGeometry(0.07, 0.5, 1, 9), pipe = new T.CylinderGeometry(0.5, 0.5, 1, 9);
    function mesh(p, geo, c, x, y, z, w, h, d, light = false) {
        let m = new T.Mesh(geo, mat(c, light));
        m.position.set(x, y, z);
        m.scale.set(w, h, d);
        m.castShadow = !light && Math.max(w, h, d) > 0.28;
        m.receiveShadow = !light;
        p.add(m);
        return m;
    }
    const box = (p, x, y, z, w, h, d, c, l) => mesh(p, cube, c, x, y, z, w, h, d, l);
    const cyl = (p, x, y, z, w, h, c, l) => mesh(p, round, c, x, y, z, w, h, w, l);
    function rod(p, x, y, z, X, Y, Z, r, c, l = false) {
        let v = new T.Vector3(X - x, Y - y, Z - z), m = mesh(p, pipe, c, (X + x) / 2, (Y + y) / 2, (Z + z) / 2, r, v.length(), r, l);
        m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize());
        return m;
    }
    function caption(p, str, x, y, z, w, h, col = '#ffffff', bg = '#124569') {
        const can = document.createElement('canvas');
        can.width = 768;
        can.height = 128;
        let c = can.getContext('2d');
        c.fillStyle = bg;
        c.fillRect(0, 0, 768, 128);
        c.fillStyle = col;
        c.font = 'bold 90px Arial';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(str, 384, 69, 721);
        let tex = new T.CanvasTexture(can);
        tex.colorSpace = T.SRGBColorSpace;
        tex.anisotropy = 4;
        let m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex }));
        m.position.set(x, y, z);
        m.userData.custom = true;
        p.add(m);
        return m;
    }
    const lightCan = document.createElement('canvas');
    lightCan.width = lightCan.height = 96;
    let gr = lightCan.getContext('2d'), fill = gr.createRadialGradient(48, 48, 0, 48, 48, 47);
    [
        [0, '#fff'],
        [0.14, '#ffffffaa'],
        [0.42, '#ffffff24'],
        [1, '#ffffff00'],
    ].forEach(([k, v]) => fill.addColorStop(k, v));
    gr.fillStyle = fill;
    gr.fillRect(0, 0, 96, 96);
    const aura = new T.CanvasTexture(lightCan);
    function glow(p, x, y, z, c, s = 0.9) {
        const m = new T.Sprite(new T.SpriteMaterial({
            map: aura,
            color: c,
            transparent: true,
            blending: T.AdditiveBlending,
            depthWrite: false,
            opacity: 0.85,
        }));
        m.position.set(x, y, z);
        m.scale.set(s, s, s);
        p.add(m);
        return m;
    }
    function smooth(a) {
        let k = Math.min(1, Math.max(0, a));
        return k * k * (3 - 2 * k);
    }
    function rise(p, x, z, delay, h = 1) {
        return moving(p, x, 0, z, (g, t, s) => {
            const e = smooth((s - delay) / 1.05);
            g.visible = e > 0;
            g.scale.y = 0.025 + 0.975 * e;
            g.position.y = (1 - e) * (-0.24 * h);
        });
    }
    const abs = Math.abs, max = Math.max, min = Math.min, sq = Math.sqrt;
    const sphere = new T.SphereGeometry(0.5, 16, 10);
    function oval(p, x, y, z, w, h, d, c) {
        return mesh(p, sphere, c, x, y, z, w, h, d);
    }
    const aoPlane = new T.PlaneGeometry(1, 1);
    aoPlane.rotateX(-PI / 2);
    const aoMat = new T.MeshBasicMaterial({ map: aura, color: 0x151818, opacity: 0.79, transparent: true, depthWrite: false });
    function shade(p, x, z, w, d, y = 0.056) {
        mesh(p, aoPlane, aoMat, x, y, z, w, 1, d, true);
    }
    function stone(p, x, y, z, w, h, d, c) {
        return mesh(p, ball, c, x, y, z, w, h, d);
    }
    function taper(p, x, y, z, b, t, h, c, N = 28) {
        const key = 'cone' + b + ':' + t + ':' + N;
        if (!mats.has(key))
            mats.set(key, new T.CylinderGeometry(t / 2, b / 2, 1, N));
        return mesh(p, mats.get(key), c, x, y, z, 1, h, 1);
    }
    function flat(p, x, y, z, w, d, col) {
        return box(p, x, y, z, w, 0.045, d, col);
    }
    function base(p, c = '#a0af82') {
        box(p, 0, -0.64, 0, 23.84, 0.18, 15.84, '#1b2938');
        box(p, 0, -0.37, 0, 24, 0.46, 16, '#364352');
        box(p, 0, -0.145, 0, 24.02, 0.027, 16.02, accent);
        box(p, 0, -0.066, 0, 24, 0.13, 16, c);
    }
    function hash(i, j) {
        let r = sin(i * 71.33 + j * 373.45 + 9.48) * 5723.414;
        return r - Math.floor(r);
    }
    function noise(x, y) {
        let a = Math.floor(x), b = Math.floor(y), u = smooth(x - a), v = smooth(y - b);
        return (hash(a, b) * (1 - u) + hash(a + 1, b) * u) * (1 - v) + (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v;
    }
    function rough(x, z) {
        return (noise(x, z) * 0.45 +
            noise(x * 2.57, z * 2.57) * 0.28 +
            noise(x * 6.23, z * 6.23) * 0.14 +
            noise(x * 14.2, z * 14.2) * 0.08 +
            noise(x * 39.3, z * 39.3) * 0.05);
    }
    function terrain(p, H, color, nx = 168, nz = 92, end = 8) {
        const geo = new T.PlaneGeometry(24, end + 8, nx, nz);
        geo.rotateX(-PI / 2);
        geo.translate(0, 0, (end - 8) / 2);
        let v = geo.attributes.position, colors = [], heights = [];
        for (let j = 0; j <= nz; j++)
            for (let i = 0; i <= nx; i++) {
                let n = j * (nx + 1) + i, x = v.getX(n), z = v.getZ(n);
                let y = H(x, z);
                heights[n] = y;
                v.setY(n, y);
            }
        for (let j = 0; j <= nz; j++)
            for (let i = 0; i <= nx; i++) {
                let n = j * (nx + 1) + i, x = v.getX(n), z = v.getZ(n), y = heights[n], slope = (Math.hypot(heights[n + 1] - y || 0, heights[n + nx + 1] - y || 0) * nx) / 24;
                let c = new T.Color(color(x, y, z, slope)).multiplyScalar(0.79 + 0.13 * noise(x * 4, z * 4) + 0.22 * noise(x * 1.16, z * 1.16));
                colors.push(c.r, c.g, c.b);
            }
        geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        let ground = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: false }));
        ground.material.onBeforeCompile = (shader) => {
            shader.vertexShader =
                'varying vec3 coord;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncoord=position;');
            shader.fragmentShader =
                'varying vec3 coord;\n' +
                    shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 vec3 noise3 = floor(coord*24.);
 float s=fract(sin(dot(noise3,vec3(7.23,43.8,22.2)))*8135.12);
 diffuseColor.rgb*=.82+.35*s;
 `);
        };
        ground.receiveShadow = true;
        ground.castShadow = true;
        ground.userData.custom = true;
        p.add(ground);
        let wall = [];
        function edge(u, vx) {
            let a = new T.Vector3().fromBufferAttribute(v, u), b = new T.Vector3().fromBufferAttribute(v, vx);
            wall.push(a.x, -0.02, a.z, ...a, ...b, ...b, b.x, -0.02, b.z, a.x, -0.02, a.z);
        }
        for (let x = 0; x < nx; x++) {
            edge(x, x + 1);
            let n = x + nz * (nx + 1);
            edge(n, n + 1);
        }
        for (let z = 0; z < nz; z++) {
            let n = z * (nx + 1);
            edge(n, n + nx + 1);
            edge(n + nx, n + 2 * nx + 1);
        }
        let wg = new T.BufferGeometry();
        wg.setAttribute('position', new T.Float32BufferAttribute(wall, 3));
        wg.computeVertexNormals();
        const sides = new T.Mesh(wg, new T.MeshLambertMaterial({ color: '#566065', side: T.DoubleSide }));
        sides.userData.custom = true;
        p.add(sides);
    }
    function ridge(p, height = 6, near = -2.7, snow = 0.68, seed0 = 1) {
        const size = 289 * 97;
        const field = heights.slice(seed0 * size, (seed0 + 1) * size);
        const dx = height * (seed0 === 8 ? 1.075 : seed0 === 5 ? 0.81 : 0.873);
        for (let pass = 0; pass < 4; pass++) {
            const copy = field.slice();
            for (let j = 1; j < 96; j++)
                for (let k = 1; k < 288; k++) {
                    let i = j * 289 + k;
                    field[i] = Math.round((4 * copy[i] + copy[i - 1] + copy[i + 1] + copy[i - 289] + copy[i + 289]) / 8);
                }
        }
        function H(x, z) {
            let d = near - z;
            if (d <= 0)
                return -0.049;
            let q = d / (near + 8), u = clamp((x + 12) * 12, 0, 287.999), v = clamp(q * 96, 0, 95.999);
            let i = Math.floor(v) * 289 + Math.floor(u), t = u % 1, f = v % 1;
            let value = ((field[i] * (1 - t) + field[i + 1] * t) * (1 - f) + (field[i + 289] * (1 - t) + field[i + 290] * t) * f) / 255;
            let gain = smooth(q * 3.6) * (0.73 + 0.27 * smooth(q)) * (1 - 0.32 * smooth((abs(x) - 9) / 3));
            return max(-0.042, dx * (value * 0.93 + 0.038) * gain - 0.045);
        }
        let low = seed0 === 1 || seed0 === 7, wet = seed0 === 4;
        terrain(p, H, (x, y, z, sl) => {
            let a = y / dx, r = noise(x * 3.3, z * 4.33) - 0.5;
            let h = a + r * 0.045 + 0.13 * noise(x * 0.51, z * 0.39);
            let col = new T.Color(low ? '#aaa16c' : wet ? '#588046' : '#849b60');
            col.lerp(new T.Color(wet ? '#335b3d' : '#646f5c'), smooth((h + sl * 0.079 - 0.1) / 0.26));
            col.lerp(new T.Color(low ? '#86745e' : '#777b7f'), smooth((h + sl * 0.05 - 0.32) / 0.26));
            col.lerp(new T.Color('#bfccd6'), smooth((h - 0.41) / 0.44) * 0.64);
            col.lerp(new T.Color('#f1f7fb'), smooth((h - 0.026 * sl - snow + 0.092) / 0.12));
            col.lerp(new T.Color('#96b3d8'), 0.19 * smooth((near - z) / (near + 8)));
            return col;
        }, device ? 176 : 288, device ? 68 : 96, near);
        return H;
    }
    const greens = ['#365c39', '#385c2c', '#7d933e', '#678443', '#4c7635', '#315e40', '#81994e'];
    function tree(p, x, z, s = 1, pine = false, flowers = false) {
        let g = Group(p, x, 0.02, z);
        g.scale.setScalar(s);
        shade(g, 0, 0, 3.82, 3.82, 0.069);
        cyl(g, 0, 0.62, 0, 0.082, 1.21, '#594730');
        let col = greens[Math.floor(rnd() * greens.length)];
        if (pine) {
            let c = ['#315440', '#174035', '#285344'][Math.floor(rnd() * 3)];
            for (let j = 0; j < 6; j++) {
                let d = 0.94 - j * 0.12;
                mesh(g, cone, c, 0, 0.79 + 0.269 * j, 0, d, 1.07 - j * 0.046, d);
                for (let k = 0; k < 3; k++) {
                    let t = k * 2.094 + j * 1.49;
                    stone(g, cos(t) * d * 0.24, 0.48 + 0.26 * j, sin(t) * d * 0.24, d * 0.44, d * 0.43, d * 0.51, c);
                }
            }
        }
        else {
            for (let j = 0; j < 7; j++) {
                let a = j * 2.4, r = 0.36 * rnd() + 0.11;
                let c = flowers
                    ? ['#f8cecc', '#d98487', '#f4acae', '#f5dbcf'][j % 4]
                    : j % 3
                        ? col
                        : greens[Math.floor(rnd() * greens.length)];
                stone(g, cos(a) * r, 1.2 + rnd() * 0.63, sin(a) * r, 0.7 + rnd() * 0.4, 0.86 + rnd() * 0.44, 0.62 + rnd() * 0.38, c);
            }
        }
    }
    function poplar(p, x, z, h = 2) {
        cyl(p, x, h * 0.28, z, 0.052, h * 0.56, '#80684e');
        for (let j = 0; j < 3; j++)
            stone(p, x + sin(j * 3) * 0.1, h * (0.49 + j * 0.16), z + 0.06 * cos(4 * j), h * (0.26 - 0.04 * j), h * 0.58, h * 0.21, greens[1 + j]);
    }
    function grass(p, N, area) {
        for (let i = 0; i < N; i++) {
            let [x, y, z] = area();
            let size = 0.04 + rnd() * 0.13;
            stone(p, x, y, z, size * 2.3, size, size, ['#4a6734', '#9fa24a', '#e2be77', '#f3d6aa'][i % 4]);
        }
    }
    function house(p, x, z, s = 1, hue, high = 1) {
        let a = Group(p, x, 0.018, z);
        a.scale.setScalar(s);
        shade(a, 0, 0, 6.35, 4.46);
        let h = 0.99 * high;
        box(a, 0, h / 2, 0, 2.33, h, 1.72, ['#e8d7b5', '#d7c19f', '#ded7cb', '#d7b292'][Math.floor(rnd() * 4)]);
        let roof = hue || ['#7d392a', '#68717b', '#526b70', '#a14931', '#3a766b'][Math.floor(rnd() * 5)];
        for (let side of [-1, 1]) {
            box(a, 0, h + 0.2, side * 0.485, 2.61, 0.114, 1.12, roof).rotation.x = side * 0.46;
            for (let i of [-0.78, 0, 0.78]) {
                box(a, i, h * 0.53, side * 0.87, 0.44, 0.51, 0.044, '#f1ead9');
                box(a, i, h * 0.53, side * 0.899, 0.36, 0.42, 0.034, '#374e5e');
                box(a, i, h * 0.53, side * 0.92, 0.032, 0.43, 0.025, cream);
            }
        }
        box(a, 0.74, h + 0.38, 0.29, 0.21, 0.84, 0.21, '#bba48f');
    }
    function village(p, count, z = -2.5, scale = 0.68) {
        for (let i = 0; i < count; i++) {
            let x = -10.9 + (i * 21.8) / (count - 1);
            house(p, x, z + rnd() * 0.5, scale * (0.85 + 0.24 * rnd()));
            poplar(p, x - 0.9, z + 0.54, scale * (1.91 + rnd()));
        }
    }
    function people(p, x, z, s = 0.64, shirt = cream) {
        let g = Group(p, x, 0, z);
        g.scale.setScalar(s);
        for (let f of [-1, 1])
            rod(g, 0, 0.41, 0, f * 0.084, 0.02, 0.06 * f, 0.08, '#344254');
        oval(g, 0, 0.56, 0, 0.25, 0.44, 0.16, shirt);
        oval(g, 0, 0.87, 0, 0.18, 0.226, 0.18, '#ac7350');
    }
    function yurt(p, x, z, s = 1) {
        let a = Group(p, x, 0.02, z);
        a.scale.setScalar(s);
        shade(a, 0, 0, 7.35, 7.35);
        cyl(a, 0, 0.58, 0, 2.8, 1.16, '#efe7dc');
        taper(a, 0, 1.42, 0, 2.93, 1.18, 0.6, '#e3dad1');
        for (let h of [0.14, 1, 1.13])
            cyl(a, 0, h, 0, 2.84, 0.071, '#863932');
        cyl(a, 0, 1.75, 0, 1.18, 0.101, '#9e3f2e');
        cyl(a, 0, 1.807, 0, 0.88, 0.035, '#362a23');
        box(a, 0, 0.54, 1.37, 0.61, 1.08, 0.115, '#734634');
        box(a, 0, 0.48, 1.44, 0.49, 0.96, 0.04, '#1d292b');
        for (let i = 0; i < 24; i++) {
            let t = (i * PI) / 12;
            box(a, 1.39 * cos(t), 0.65, 1.39 * sin(t), 0.1, 0.09, 0.14, '#a54a34');
        }
    }
    function lamp(p, x, z, h = 1.68) {
        cyl(p, x, h / 2, z, 0.052, h, '#334963');
        cyl(p, x, h, z, 0.24, 0.075, ink);
        cyl(p, x, h - 0.075, z, 0.18, 0.14, '#ffdf86', true);
        glow(p, x, h - 0.09, z, '#ffbd51', 0.62);
    }
    function street(p, z, w = 2.6) {
        box(p, 0, 0.018, z, 24, 0.05, w, asphalt);
        for (let f of [-1, 1]) {
            box(p, 0, 0.064, z + f * (w / 2 - 0.14), 24, 0.018, 0.044, cream);
            box(p, 0, 0.07, z + f * (w / 2 + 0.015), 24, 0.11, 0.11, '#e5d8bd');
        }
        for (let i = -11.5; i < 12; i += 1.45)
            box(p, i, 0.052, z, 0.8, 0.012, 0.047, '#fff4c8');
        for (let x of [-7.8, 7.8])
            for (let i = -w / 2 + 0.28; i < w / 2 - 0.18; i += 0.29)
                box(p, x, 0.064, z + i, 0.86, 0.01, 0.125, '#e7eaed');
    }
    function car(p, x, z, c, angle = 0) {
        let a = Group(p, x, 0.055, z);
        a.rotation.y = angle;
        box(a, 0, 0.191, 0, 0.97, 0.18, 0.446, c);
        box(a, -0.05, 0.322, 0, 0.57, 0.15, 0.4, glass);
        box(a, -0.05, 0.397, 0, 0.49, 0.036, 0.41, c);
        for (let f of [-1, 1]) {
            for (let b of [-1, 1])
                cyl(a, 0.31 * b, 0.113, 0.215 * f, 0.2, 0.075, '#202a37').rotation.x = PI / 2;
            box(a, 0.49, 0.19, f * 0.14, 0.016, 0.055, 0.104, '#fff6c4', true);
            box(a, -0.49, 0.19, f * 0.15, 0.016, 0.055, 0.09, '#ff5342', true);
        }
        return a;
    }
    function traffic(p, z) {
        for (let i = 0; i < 8; i++) {
            const dir = i % 2 ? 1 : -1;
            const a = moving(p, 0, 0, z + 0.55 * dir, (m, t) => {
                m.position.x = (((t * (1.36 + (i % 2) * 0.24) + i * 3.06) % 25) - 12.5) * dir;
                let r = smooth((12.33 - Math.abs(m.position.x)) / 0.87);
                m.visible = r > 0.03;
                m.scale.setScalar(r);
            });
            car(a, 0, 0, [cream, '#cf4e2e', '#51bfbb', '#2d74ba', '#c7cddd', gold, cream, '#53667b'][i], dir > 0 ? 0 : PI);
        }
    }
    function tower(p, x, z, w, d, h, c, delay, office = false) {
        let g = rise(p, x, z, delay);
        box(g, 0, h / 2, 0, w, h, d, c);
        let floors = Math.max(2, Math.round(h / 0.67));
        for (let i = 0; i < floors; i++) {
            let y = ((i + 0.54) * h) / floors;
            for (let side of [-1, 1]) {
                let col = office ? '#387492' : '#304761';
                box(g, 0, y, side * d * 0.5, w * 0.9, (h / floors) * 0.55, 0.05, col);
                box(g, (w / 2) * side, y, 0, 0.045, (h / floors) * 0.55, d * 0.9, col);
                if (office) {
                    box(g, 0, (i * h) / floors, 0, w + 0.09, 0.053, d + 0.09, '#97c1cf');
                }
                for (let k = -1; k <= 1; k++)
                    if (rnd() < 0.19)
                        box(g, k * w * 0.275, y, side * (d / 2 + 0.032), w * 0.21, 0.23, 0.016, '#ffdb85', true);
            }
        }
        for (let i = -1; i <= 1; i++) {
            for (let f of [-1, 1])
                box(g, i * w * 0.28, h / 2, f * d * 0.51, office ? 0.04 : 0.096, h, 0.095, c);
            box(g, w / 2 + 0.02, h / 2, i * d * 0.28, 0.056, h, 0.09, c);
            box(g, -w / 2 - 0.02, h / 2, i * d * 0.28, 0.056, h, 0.09, c);
        }
        box(g, 0, h + 0.05, 0, w + 0.14, 0.14, d + 0.14, cream);
        box(g, 0, h + 0.14, 0, w * 0.87, 0.08, d * 0.86, '#82949c');
        box(g, -0.12, h + 0.28, -0.17, w * 0.37, 0.3, d * 0.44, '#abb7be');
        for (let i = 0; i < 2; i++)
            box(g, w * 0.25, h + 0.24, i * 0.42 - 0.24, 0.27, 0.22, 0.27, cream);
        if (office) {
            cyl(g, 0, h + 0.64, 0, 0.047, 0.86, ink);
            cyl(g, 0, h + 1.06, 0, 0.08, 0.083, '#ff7152', true);
        }
    }
    function flag(p, x, z, h) {
        let pole = rise(p, x, z, 0.4);
        cyl(pole, 0, h / 2, 0, 0.088, h, '#e5d1a2');
        mesh(pole, ball, gold, 0, h + 0.058, 0, 0.18, 0.18, 0.18);
        for (let i = 0; i < 3; i++)
            box(pole, 0, 0.1 + 0.2 * i, 0, 1.2 - i * 0.26, 0.2, 1.2 - i * 0.26, cream);
        let cvs = document.createElement('canvas');
        cvs.width = 512;
        cvs.height = 308;
        let q = cvs.getContext('2d');
        q.fillStyle = '#e61d31';
        q.fillRect(0, 0, 512, 308);
        q.translate(256, 154);
        q.fillStyle = '#ffdf36';
        for (let i = 0; i < 40; i++) {
            q.rotate(PI / 20);
            q.beginPath();
            q.moveTo(-5, 52);
            q.lineTo(0, 102);
            q.lineTo(6, 52);
            q.fill();
        }
        q.beginPath();
        q.arc(0, 0, 55, 0, PI * 2);
        q.fill();
        q.clip();
        q.lineWidth = 5;
        q.strokeStyle = '#ca1421';
        for (let side of [-1, 1])
            for (let i = -1; i <= 1; i++) {
                q.beginPath();
                q.moveTo(-60, -51 * side + i * 9);
                q.quadraticCurveTo(20 * side, -33 + i * 9, 60, 60 * side + i * 9);
                q.stroke();
            }
        let tex = new T.CanvasTexture(cvs);
        tex.colorSpace = T.SRGBColorSpace;
        let geo = new T.PlaneGeometry(3.6, 2.16, 30, 8);
        geo.translate(1.8, -1.08, 0);
        let f = new T.Mesh(geo, new T.MeshLambertMaterial({ map: tex, side: T.DoubleSide }));
        f.position.y = h - 0.11;
        f.rotation.y = -0.18;
        f.userData.custom = true;
        pole.add(f);
        let pos = geo.attributes.position, orig = pos.array.slice();
        motions.push((t) => {
            for (let i = 0; i < pos.count; i++) {
                let u = orig[i * 3], v = orig[i * 3 + 1];
                pos.setZ(i, ((sin(u * 3.2 - t * 3.4 + v * 0.6) * 0.26 + cos(u * 1.7 - t * 2.3) * 0.16) * u) / 3.6);
                pos.setY(i, v + ((0.08 * sin(u * 2.9 - t * 3.4) - 0.063) * u) / 3.6);
            }
            pos.needsUpdate = true;
            geo.computeVertexNormals();
        });
    }
    function hall(p) {
        const g = rise(p, 0, -1.85, 0.12);
        for (let i = 0; i < 6; i++)
            box(g, 0, 0.065 + i * 0.12, 0, 9.5 - i * 0.28, 0.135, 5.72 - i * 0.29, cream);
        box(g, 0, 1.6, 0, 7.7, 1.88, 3.68, glass);
        for (let i = -6; i <= 6; i++)
            box(g, i * 0.58, 1.61, 1.9, 0.13, 1.92, 0.18, cream);
        box(g, 0, 2.57, 0, 8.7, 0.19, 4.48, '#cba16c');
        box(g, 0, 3.48, 0, 8.6, 1.72, 4.32, '#e4d6b9');
        for (let i = -13; i <= 13; i++)
            box(g, i * 0.314, 3.48, 2.176, 0.038, 1.72, 0.034, '#b8aa92');
        box(g, 0, 4.38, 0, 8.74, 0.12, 4.48, cream);
        box(g, 0, 4.46, 0, 7.99, 0.08, 3.88, '#aaa290');
        cyl(g, 0, 3.52, 2.23, 0.89, 0.1, '#cd9b42').rotation.x = PI / 2;
        cyl(g, 0, 3.52, 2.29, 0.67, 0.05, '#256284').rotation.x = PI / 2;
        cyl(g, 0, 3.52, 2.33, 0.34, 0.05, '#ffcf52', true).rotation.x = PI / 2;
        for (let i = -5; i <= 5; i++)
            box(g, i * 0.73, 2.44, 2.04, 0.43, 0.06, 0.06, '#ffca67', true);
    }
    function fountain(p, x, z) {
        cyl(p, x, 0.12, z, 2.12, 0.24, '#e7d6ad');
        cyl(p, x, 0.26, z, 1.89, 0.05, '#41adca');
        for (let i = 0; i < 11; i++) {
            let u = (i * 2 * PI) / 11;
            rod(p, x, 0.32, z, x + cos(u) * 0.41, 0.8, z + sin(u) * 0.41, 0.04, '#c2f6ff', true);
            let drop = moving(p, x, 0, z, (g, t) => {
                let k = (t * 0.85 + i * 0.273) % 1;
                g.position.set(x + cos(u) * k * 0.96, 0.31 + 3.3 * k * (1 - k), z + sin(u) * k * 0.96);
            });
            mesh(drop, ball, '#ddffff', 0, 0, 0, 0.075, 0.1, 0.075, true);
        }
    }
    function capital(p) {
        base(p, '#cac4b7');
        for (let x = -11; x < 12; x++)
            for (let z = -6; z <= 4; z++)
                flat(p, x, 0.002, z, 0.98, 0.98, (x + z) % 3 ? '#c5bfb4' : '#d2cbbb');
        for (let f of [-1, 1]) {
            flat(p, f * 8.69, 0.044, -0.33, 6.5, 9.3, '#669050');
            for (let i = 0; i < 22; i++)
                tree(p, f * (6.1 + rnd() * 5), -4.5 + rnd() * 7, 0.61 + rnd() * 0.78, i % 4 === 0);
            for (let i = 0; i < 7; i++)
                poplar(p, f * (5.74 + 0.94 * i), -5.29, 2.77 + rnd() * 1.96);
            for (let i = 0; i < 5; i++)
                lamp(p, f * (6.52 + i * 1.1), 3.55, 1.53);
            let a = Group(p, f * 3.36, 0.05, 2.61);
            a.scale.setScalar(1.22);
            fountain(a, 0, 0);
            for (let j = 0; j < 5; j++)
                rod(a, j * 0.075 - 0.16, 0.14, 0, j * 0.09 - 0.16, 1.76 - abs(j - 2) * 0.18, 0, 0.058, '#cbf4ff', true);
        }
        shade(p, 0, -3.65, 22, 12, 0.054);
        ridge(p, 4.9, -5.78, 0.62, 8);
        let museum = Group(p, 0, 0.03, -2.4);
        museum.scale.set(1.27, 1.05, 1);
        hall(museum);
        for (let i = 0; i < 17; i++)
            tree(p, -11 + i * 1.36, -5.99, 0.89 + rnd() * 0.42, true);
        flag(p, -5.37, 1.87, 8.97);
        let a = rise(p, 0.12, 0.73, 0.43);
        for (let j = 0; j < 4; j++)
            box(a, 0, 0.08 + j * 0.134, 0, 2 - j * 0.26, 0.145, 1.68 - j * 0.19, '#9f8e7e');
        taper(a, 0, 1.62, 0, 1.19, 0.85, 2.21, '#c6ad94', 4).rotation.y = PI / 4;
        box(a, 0, 2.76, 0, 1.14, 0.17, 0.94, '#574431');
        let b = '#433628';
        oval(a, 0, 3.32, 0, 1.08, 0.47, 0.35, b);
        oval(a, -0.48, 3.56, 0, 0.36, 0.72, 0.27, b).rotation.z = 0.46;
        oval(a, -0.72, 3.81, 0, 0.5, 0.2, 0.24, b).rotation.z = 0.36;
        for (let f of [-1, 1]) {
            rod(a, 0.35, 3.28, 0.12 * f, 0.41 + 0.13 * f, 2.8, 0.17 * f, 0.109, b);
            rod(a, -0.4, 3.28, 0.12 * f, -0.57, 3 + 0.14 * f, 0.13 * f, 0.102, b);
        }
        rod(a, 0.4, 3.4, 0, 0.83, 2.99, 0, 0.134, b);
        oval(a, 0.03, 3.86, 0, 0.34, 0.79, 0.43, b);
        oval(a, 0.03, 4.32, 0, 0.25, 0.33, 0.25, b);
        rod(a, 0, 3.99, 0.14, 0.45, 4.25, 0.22, 0.105, b);
        rod(a, 0.03, 3.93, 0, -0.44, 3.68, 0.23, 0.09, b);
        for (let i = 0; i < 15; i++)
            people(p, (-1) ** i * (0.85 + rnd() * 1.46), 1.94 + rnd() * 2, 0.41, [ink, cream, '#a3482d'][i % 3]);
        street(p, 5.9);
        traffic(p, 5.9);
        for (let j = 0; j < 18; j++)
            tree(p, -11 + j * 1.29, 7.56, 0.4 + rnd() * 0.26);
    }
    function osh(p) {
        base(p, '#9b9f65');
        function H(x, z) {
            let t = x + 1 + z * 0.61;
            let edge = smooth((7.3 - abs(z + 1.9)) / 4.3) * smooth((12 - abs(t)) / 3.64);
            let peaks = 3.45 * Math.exp(-(((t - 2.1) / 2.82) ** 2)) + 2.19 * Math.exp(-(((t + 4.76) / 2.6) ** 2));
            let a = edge * (2.5 + peaks + 2.81 * (rough(x * 0.44 + z * 0.23, z * 0.28) - 0.41));
            return max(0, a * smooth((5.2 - z) / 3.1) - 0.015);
        }
        terrain(p, H, (x, y, z, s) => s > 0.96 || y > 3.9
            ? ['#94826c', '#b49d83', '#b9a791', '#8b7968'][Math.floor(4 * noise(x * 2, z * 1.4))]
            : y > 2
                ? '#88924e'
                : '#718f49');
        const gate = rise(p, 1.67, 2.21, 0.05);
        box(gate, 0, 2.01, 0, 2.63, 2.84, 1.75, '#ab9983');
        for (let i = 0; i < 32; i++) {
            let a = (PI * i) / 31;
            box(gate, 1.53 * cos(a), 2.59 + 1.53 * sin(a), 0.86, 0.182, 0.32, 0.39, '#e2d6bd').rotation.z = a - PI / 2;
        }
        cyl(gate, 0, 2.59, 0.89, 2.89, 0.12, '#302f2a').rotation.x = PI / 2;
        for (let j = -6; j <= 6; j++) {
            let x = j * 0.189;
            box(gate, x, 2.45, 1.04, 0.08, 1.99 - 0.02 * j * j, 0.077, cream);
        }
        box(gate, 0, 1.54, 1.11, 3.68, 0.36, 1.17, '#dcccb0');
        for (let i = 0; i < 12; i++)
            box(p, 1.67, 1.33 - 0.11 * i, 3.85 + i * 0.153, 2, 0.155, 0.26, '#c3b496');
        for (let i = 0; i < 220; i++) {
            let x = rnd() * 23.45 - 11.7, z = rnd() * 11.73 - 6.61, y = H(x, z);
            if (y < 2.64 && !(abs(x - 1.7) < 2.3 && z > 1.7))
                tree(Group(p, 0, y - 0.13, 0), x, z, 0.23 + rnd() * 0.41);
        }
        for (let j = 0; j < 17; j++)
            house(Group(p, 0, H(-11 + j * 1.32, -7.34), 0), -11 + j * 1.32, -7.34, 0.46);
        street(p, 6.57, 2.15);
        traffic(p, 6.57);
        for (let x = -11; x < 12; x += 1.54)
            poplar(p, x, 7.86, 1.15);
    }
    function minaret(p, x, z, uz = false) {
        shade(p, x, z, 9, 9);
        let a = rise(p, x, z, 0.09), red = '#b56843', buff = '#d59160';
        taper(a, 0, 0.43, 0, 4.17, 3.54, 0.87, '#995336', 8);
        taper(a, 0, 4, 0, 3.04, 1.86, 6.48, '#bb764e', 40);
        for (let j = 0; j < 58; j++) {
            let y = 0.89 + j * 0.109, diam = 3.09 - (y - 0.78) * 0.182;
            cyl(a, 0, y, 0, diam, j % 6 === 0 ? 0.096 : 0.023, j % 6 === 0 ? '#874931' : buff);
            if (j % 6 === 1)
                for (let i = 0; i < 25; i++) {
                    let r = diam * 0.5, t = (i * PI * 2) / 25;
                    box(a, r * sin(t), y + 0.062, r * cos(t), 0.111, 0.111, 0.111, buff).rotation.z = 0.74;
                }
        }
        cyl(a, 0, 7.25, 0, 1.98, 0.12, red);
        if (uz) {
            for (let i = 0; i < 12; i++) {
                let t = (i * PI) / 6;
                cyl(a, 0.86 * cos(t), 7.81, 0.86 * sin(t), 0.162, 1.09, red);
            }
            cyl(a, 0, 8.39, 0, 2.13, 0.17, buff);
            oval(a, 0, 8.44, 0, 1.99, 1.26, 1.99, '#986447');
        }
        else {
            cyl(a, 0, 7.321, 0, 1.69, 0.03, '#472f22');
            box(a, 0, 1.83, 1.38, 0.56, 1.17, 0.1, '#33271e');
            for (let i = 0; i < 13; i++) {
                box(a, -0.16 * i, 1.16 - 0.085 * i, 1.77, 0.185, 0.13, 0.62, ink);
                rod(a, -0.16 * i, 1.16 - 0.085 * i, 2.03, -0.16 * i, 1.65 - 0.085 * i, 2.03, 0.026, ink);
            }
        }
    }
    function portal(g, c, w = 3, h = 3) {
        box(g, 0, h / 2, 0, w, h, 0.45, c);
        for (let f of [-1, 1])
            for (let i = 0; i < 3; i++) {
                box(g, f * w * (0.45 - i * 0.04), h * 0.5, 0.24, 0.056, h * 0.98, 0.09, i % 2 ? '#7c492d' : '#d09b6b');
                box(g, 0, h * (0.96 - i * 0.033), 0.24, w * 0.91, 0.069, 0.09, i % 2 ? '#814937' : '#ce9362');
            }
        box(g, 0, h * 0.281, 0.255, w * 0.442, h * 0.57, 0.048, '#54352b');
        for (let i = 0; i < 18; i++) {
            let ratio = i / 18;
            box(g, 0, h * (0.56 + ratio * 0.199), 0.26, w * 0.442 * sq(1 - ratio ** 1.45), h * 0.018, 0.05, '#54352b');
        }
        box(g, 0, h * 0.197, 0.32, w * 0.274, h * 0.397, 0.054, '#2b2925');
        for (let f of [-1, 1])
            cyl(g, f * w * 0.494, h * 0.51, 0, w * 0.093, h * 1.04, c);
    }
    function monument(p, k) {
        const tash = k === 7, uz = k === 2, bur = k === 6;
        base(p, tash ? '#ac9e6a' : '#909950');
        ridge(p, tash ? 5.81 : 5.4, tash ? -1.8 : -2.78, tash ? 0.91 : k === 2 ? 0.92 : 0.67, k);
        grass(p, 720, () => [rnd() * 23.93 - 11.96, 0.001, rnd() * 10.1 - 2.24]);
        if (bur || uz)
            minaret(p, uz ? -4.22 : -1.33, -0.49, uz);
        if (uz || k === 3) {
            shade(p, uz ? 3.96 : 0, 0, uz ? 17 : 11, 10, 0.075);
            let block = rise(p, uz ? 3.96 : 0, 0.62, 0.17);
            block.rotation.y = uz ? -0.34 : 0.15;
            if (!uz)
                block.scale.setScalar(1.42);
            for (let j = 0; j < (uz ? 3 : 1); j++) {
                let g = Group(block, uz ? (j - 1) * 2.78 : 0, 0, 0);
                let col = uz ? '#ad6944' : '#b0724e';
                box(g, 0, 1.23, -0.78, 2.8, 2.46, 3.56, col);
                portal(Group(g, 0, 0, 1.13), col, 2.8, j === 1 ? 3.45 : 3.21);
                if (!uz) {
                    taper(g, 0, 3.49, -0.78, 2.88, 0.52, 2.16, '#ad6840', 12);
                    for (let i = 0; i < 12; i++)
                        rod(g, 1.41 * cos((i * PI) / 6), 2.49, 1.41 * sin((i * PI) / 6) - 0.78, 0.26 * cos((i * PI) / 6), 4.58, 0.26 * sin((i * PI) / 6) - 0.78, 0.13, '#c28452');
                }
                else
                    oval(g, 0, 2.51, -0.81, 2.63, 1.62, 2.64, '#aa6848');
            }
        }
        if (tash) {
            shade(p, 0, 0.5, 21, 13, 0.075);
            let a = rise(p, 0, 0.46, 0);
            box(a, 0, 1.07, -0.4, 10.58, 2.14, 5.52, '#82776a');
            oval(a, 0, 2.03, -0.48, 3.4, 3.31, 3.4, '#756b62');
            for (let f of [-1, 1]) {
                taper(a, 5.13 * f, 1.18, 2.25, 1.12, 0.91, 2.36, '#8c8175');
                for (let j = 0; j < 3; j++)
                    oval(a, 3.48 * f, 2.14, -2.41 + j * 1.91, 1.45, 0.94, 1.45, '#918579');
            }
            portal(Group(a, 0, 0, 2.79), '#84766a', 3.57, 3.57);
            for (let j = 0; j < 910; j++) {
                let x = rnd() * 10.4 - 5.2;
                if (abs(x) > 1.86)
                    box(a, x, rnd() * 2.09, 2.376, 0.15 + rnd() * 0.28, 0.12, 0.061, ['#695c50', '#a69a84', '#928171'][j % 3]);
            }
            yurt(p, -8.27, 0.7, 0.79);
            yurt(p, -9.9, 3.9, 0.56);
        }
        if (!tash)
            for (let f of [-1, 1])
                for (let i = 0; i < 15; i++) {
                    let x = f * (8.76 + rnd() * 2.66), z = -2.61 + rnd() * 9.18;
                    if (i % 3 === 0)
                        poplar(p, x, z, 2 + rnd() * 2.27);
                    else
                        tree(p, x, z, 0.53 + rnd() * 0.86, true);
                }
        if (bur) {
            yurt(p, 6.34, 0.52, 0.95);
            yurt(p, 8.12, 3.12, 0.65);
            for (let i = 0; i < 14; i++)
                stone(p, i * 1.35 - 9, 0.27 + 0.1 * rnd(), 5.61, 0.36, 0.58 + rnd() * 0.46, 0.34, '#81817b');
        }
        for (let j = 0; j < 6; j++)
            people(p, 0.85 + rnd() * 1.53, 3.45 + rnd() * 2.61, 0.41, j % 2 ? cream : '#953955');
        flat(p, 0, 0.045, 5.13, 1.79, 5.72, '#d1b894');
    }
    function country(p, k) {
        let lake = k === 5, bat = k === 1, forest = k === 4, church = k === 10;
        base(p, bat ? '#ada060' : forest ? '#6e883f' : '#859c57');
        ridge(p, bat ? 3.6 : lake ? 4.45 : forest ? 6.15 : 6.4, -1.98, bat ? 1.35 : lake ? 0.82 : 0.71, k);
        if (lake) {
            village(p, 12, -2.06, 0.73);
            for (let j = 0; j < 52; j++)
                poplar(p, -11.74 + rnd() * 23.35, -1.52 + rnd() * 1.72, 0.77 + rnd() * 1.19);
            flat(p, 0, 0.02, 3.94, 24, 8.08, '#e4cca1');
            let water = new T.PlaneGeometry(24, 6.32, 140, 50);
            water.rotateX(-PI / 2);
            let v = water.attributes.position, colors = [];
            for (let i = 0; i < v.count; i++) {
                let x = v.getX(i), d = (v.getZ(i) + 3.16) / 6.32;
                v.setZ(i, 8 - (1 - d) * (6.37 - 0.83 * cos(x * 0.28)));
                let c = new T.Color('#85e7d7').lerp(new T.Color('#006b9e'), min(1, d * 1.6)).multiplyScalar(0.78 + 0.43 * rnd());
                colors.push(c.r, c.g, c.b);
            }
            water.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
            const a = new T.Mesh(water, new T.MeshPhongMaterial({ vertexColors: true, shininess: 66, specular: 0x97baca }));
            a.position.y = 0.117;
            a.userData.custom = true;
            p.add(a);
            motions.push((t) => {
                for (let i = 0; i < v.count; i++) {
                    let x = v.getX(i), z = v.getZ(i);
                    v.setY(i, 0.028 * sin(z * 14 - t * 2 + x * 0.71) + 0.017 * sin(x * 4 + z * 9 + t * 1.8));
                }
                v.needsUpdate = true;
                water.computeVertexNormals();
            });
            for (let i = 0; i < 24; i++)
                flat(p, 1.46, 0.24, 0.96 + 0.23 * i, 0.52, 0.21, '#997756');
            for (let i = 0; i < 18; i++) {
                let x = -10.91 + i * 1.21;
                taper(p, x, 0.37, 0.54, 0.62, 0.01, 0.25, i % 2 ? cream : '#e9a456', 8);
                cyl(p, x, 0.22, 0.54, 0.04, 0.36, cream);
            }
            return;
        }
        if (church) {
            let a = rise(p, 0, 0.27, 0.07);
            a.rotation.y = -0.29;
            for (let f of [-1, 1]) {
                box(a, 0, 1.26, 0, 4.3, 2.52, 5.59, '#92542d');
                for (let j = 0; j < 23; j++) {
                    box(a, 0, 0.1 + j * 0.11, 0, 4.4, 0.066, 5.64, '#bb7d4e');
                }
                for (let j = -1; j < 2; j++) {
                    box(a, f * 2.2, 1.43, j * 1.57, 0.09, 1.42, 0.79, cream);
                    box(a, f * 2.27, 1.43, j * 1.57, 0.1, 1.25, 0.63, glass);
                }
            }
            for (let [x, z, s, h] of [
                [0, 0, 1.5, 2.47],
                [1.93, -2, 0.76, 2.4],
                [-1.93, -2, 0.76, 2.4],
                [1.93, 2, 0.76, 2.4],
                [-1.93, 2, 0.76, 2.4],
                [0, 3.46, 1.05, 2.67],
            ]) {
                let t = Group(a, x, 0, z);
                taper(t, 0, h * 0.5, 0, 2 * s, 2 * s, h, '#9b5f36', 8);
                taper(t, 0, h, 0, 2.43 * s, 1.42 * s, 0.68, '#377f65', 8);
                taper(t, 0, h + 0.84 * s, 0, 1.59 * s, 1.59 * s, 1.4 * s, '#985729', 8);
                for (let j = 0; j < 8; j++) {
                    let u = (j * PI) / 4;
                    box(t, 0.757 * s * sin(u), h + 0.83 * s, 0.757 * s * cos(u), 0.34 * s, 0.84 * s, 0.055, glass).rotation.y = u;
                }
                taper(t, 0, h + 1.82 * s, 0, 2.14 * s, 0.47 * s, 0.88 * s, '#3c876b', 8);
                cyl(t, 0, h + 2.39 * s, 0, 0.43 * s, 0.59 * s, '#277383');
                oval(t, 0, h + 2.86 * s, 0, 0.58 * s, 0.67 * s, 0.58 * s, '#d5a542');
                rod(t, 0, h + 3 * s, 0, 0, h + 3.69 * s, 0, 0.046, gold);
                rod(t, -0.16 * s, h + 3.44 * s, 0, 0.16 * s, h + 3.44 * s, 0, 0.041, gold);
            }
            box(a, 0, 0.87, 4.44, 1.03, 1.75, 0.2, '#563425');
            for (let i = 0; i < 38; i++)
                tree(p, (i % 2 ? 1 : -1) * (4.2 + rnd() * 7), -2.27 + rnd() * 8.44, 0.72 + rnd() * 1.26, true);
            return;
        }
        if (k === 0) {
            for (let i = 0; i < 6; i++)
                yurt(p, -8.12 + i * 3.1, i % 2 ? -0.37 : 2, 0.72 + 0.38 * rnd());
            flag(p, -4.45, 4.78, 7.03);
        }
        else {
            village(p, 11, -1.87, 0.89);
            for (let f of [-1, 1]) {
                for (let j = 0; j < 4; j++)
                    for (let i = 0; i < 5; i++) {
                        let x = f * (2.05 + i * 2.14 + 0.24 * rnd()), z = 0.22 + j * 2.12;
                        if (!bat && j === 1 && i % 2 === 1)
                            house(p, x, z, 1.15);
                        else if (j === 0 && i % 2 && !bat)
                            poplar(p, x, z, 4.26);
                        else
                            tree(p, x, z, 0.75 + rnd() * (forest ? 1.06 : 0.51), !bat && i % 3 === 0, bat);
                    }
            }
            flat(p, 0, 0.018, 3.54, 2.1, 8.79, '#c7b394');
            for (let i = 0; i < 8; i++)
                people(p, 0.71 * sin(i * 3.94), i * 0.87, 0.37, i % 2 ? '#952f25' : cream);
        }
        grass(p, 570, () => [(rnd() - 0.5) * 23.78, 0.02, rnd() * 9.11 - 1.43]);
    }
    function arena(p) {
        base(p, '#76866b');
        let a = Group(p, 0, 0, 0);
        a.scale.z = 0.963;
        function course(y, w, d, c) {
            box(a, 0, y, 0, 9, 0.018, d, c);
            for (let f of [-1, 1])
                mesh(a, round, c, 4.5 * f, y, 0, w, 0.018, d);
        }
        course(0.03, 11.1, 11.1, '#a44436');
        for (let i = 0; i < 6; i++) {
            let w = 10.99 - 0.38 * i;
            course(0.046 + i * 0.025, w, w, '#f1cfb6');
            course(0.059 + i * 0.025, w - 0.066, w - 0.066, '#ad4538');
        }
        course(0.198, 8.72, 8.72, '#58944c');
        for (let j = 0; j < 16; j++)
            box(a, -5.7 + j * 0.76, 0.217, 0, 0.76, 0.035, 7.28, j % 2 ? '#649841' : '#53913e');
        let line = (x, z, X, Z) => rod(a, x, 0.249, z, X, 0.249, Z, 0.046, '#f6fcde');
        for (let f of [-1, 1]) {
            line(-5.78, f * 3.55, 5.78, f * 3.55);
            line(f * 5.78, -3.55, f * 5.78, 3.55);
            for (let [x, v] of [
                [4.03, 2.17],
                [5.17, 1.06],
            ]) {
                line(f * x, -v, f * x, v);
                for (let g of [-1, 1])
                    line(f * x, g * v, f * 5.78, g * v);
            }
            for (let g of [-1, 1])
                rod(a, 5.78 * f, 0.25, 0.55 * g, 5.78 * f, 0.78, 0.55 * g, 0.046, cream);
            rod(a, 5.78 * f, 0.78, 0.55, 5.78 * f, 0.78, -0.55, 0.052, cream);
            let stand = rise(a, 0, f * 6.06, 0.07);
            stand.rotation.y = f === 1 ? PI : 0;
            for (let r = 0; r < 10; r++) {
                box(stand, 0, 0.165 + r * 0.184, -r * 0.222, 14.8, 0.195, 0.255, '#b4b8b8');
                for (let j = 0; j < 58; j++)
                    if (j % 10 !== 8)
                        box(stand, -7.07 + 0.247 * j, 0.32 + r * 0.184, -r * 0.222, 0.222, 0.147, 0.188, f === 1 ? '#347ba9' : j % 10 > 3 ? '#eebb36' : '#cb3828');
            }
            for (let side of [-1, 1]) {
                let t = rise(a, f * 8.12, side * 5.38, 0.26);
                cyl(t, 0, 2.38, 0, 0.15, 4.76, '#697882');
                let lampBox = Group(t, 0, 4.93, 0);
                lampBox.rotation.y = -f * 0.62 + (side > 0 ? PI : 0);
                box(lampBox, 0, 0, 0, 1.73, 1.02, 0.14, ink);
                for (let i = 0; i < 6; i++)
                    for (let j = 0; j < 3; j++)
                        box(lampBox, -0.69 + i * 0.28, -0.31 + j * 0.31, 0.083, 0.22, 0.245, 0.05, '#fff8de', true);
            }
            for (let j = 0; j < 18; j++)
                tree(a, f * (9.84 + rnd() * 1.73), -7.29 + j * 0.81, 0.54 + rnd() * 0.48);
        }
        line(0, -3.56, 0, 3.56);
        a.add(new T.Mesh(new T.TorusGeometry(1.01, 0.024, 5, 46), mat(cream)));
        let circle = a.children.at(-1);
        circle.rotation.x = PI / 2;
        circle.position.y = 0.25;
        for (let j = 0; j < 22; j++) {
            let m = moving(a, 0, 0.24, 0, (g, t) => g.position.set(0.58 * sin(t * 0.84 + j) + (-1) ** j * (0.5 + 0.42 * (j % 11)), 0.24, 2.83 * cos(j * 13.87) + 0.31 * sin(t + j)));
            people(m, 0, 0, 0.22, j % 2 ? '#ba1522' : cream);
        }
    }
    function office(p) {
        base(p, '#959da2');
        for (let i = 0; i < 12; i++)
            for (let j = 0; j < 8; j++)
                flat(p, -11 + i * 2, 0.011, -7 + j * 2, 1.961, 1.96, '#c0c4bf');
        let racks = rise(p, -8.2, -4, 0.07);
        for (let r = 0; r < 3; r++) {
            let x = r * 2.03;
            box(racks, x, 3.24, 0, 1.93, 6.41, 2.77, '#26333b');
            for (let j = 0; j < 17; j++) {
                box(racks, x, 0.39 + j * 0.35, 1.41, 1.76, 0.301, 0.05, '#47525e');
                for (let k = 0; k < 6; k++)
                    box(racks, x - 0.72 + k * 0.21, 0.39 + j * 0.35, 1.456, 0.144, 0.19, 0.05, '#15202a');
                box(racks, x + 0.68, 0.39 + j * 0.35, 1.46, 0.05, 0.063, 0.028, j % 4 ? cyan : gold, true);
            }
        }
        for (let i = 0; i < 3; i++) {
            let a = rise(p, [-6, 0.22, 5.93][i], [3.4, 3.4, -2.2][i], 0.15 + i * 0.12);
            a.rotation.y = i === 2 ? -0.49 : 0.04;
            box(a, 0, 2.24, 0, 5.86, 0.2, 2.9, '#cea16b');
            for (let f of [-1, 1])
                box(a, 2.49 * f, 1.09, 0, 0.24, 2.18, 2.48, '#526372');
            box(a, 0, 2.39, -0.54, 1.55, 0.1, 0.87, ink);
            box(a, 0, 3, -0.54, 0.3, 1.26, 0.28, ink);
            box(a, 0, 4.01, -0.45, 4.02, 2.42, 0.24, '#1c2630');
            box(a, 0, 4.02, -0.318, 3.83, 2.19, 0.031, '#162d42');
            caption(a, 'E-STATE', -1.18, 4.85, -0.291, 1.07, 0.21, cyan, '#162d42');
            for (let j = 0; j < 12; j++) {
                let b = moving(a, -1.53 + j * 0.274, 3.12, -0.264, (g, t) => {
                    let h = 0.7 + 0.41 * sin(t * 1.53 + j * 0.88);
                    g.scale.y = h;
                    g.position.y = 3.21 + h * 0.5;
                });
                box(b, 0, 0, 0, 0.19, 1, 0.036, j % 3 === 1 ? ice : '#20b8a3');
            }
            box(a, 0, 2.415, 0.74, 2.38, 0.13, 0.76, '#36414a');
            for (let j = 0; j < 12; j++)
                for (let k = 0; k < 4; k++)
                    box(a, -1.04 + j * 0.19, 2.492, 0.46 + k * 0.177, 0.16, 0.045, 0.132, '#22272f');
            oval(a, 1.75, 2.48, 0.69, 0.38, 0.19, 0.59, '#314250');
        }
        let g = rise(p, 8.8, 3.41, 0.42);
        shade(g, 0, 0, 9, 8, 0.09);
        box(g, 0, 1.71, 0, 3.4, 3.39, 3.15, '#eceadf');
        for (let i = 0; i < 3; i++) {
            box(g, 0, 0.56 + i * 0.78, 1.61, 3.28, 0.74, 0.13, '#c8ced3');
            box(g, 0, 0.62 + i * 0.78, 1.71, 1.13, 0.16, 0.03, '#445262');
        }
        box(g, 0, 2.93, 1.33, 2.96, 0.66, 0.6, ink);
        box(g, 0, 3.52, 0, 3.67, 0.39, 3.43, '#677079');
        box(g, 0, 3.89, -0.5, 3.34, 0.33, 2.09, cream);
    }
    function renderPlace(p, k) {
        if (k === 8)
            capital(p);
        else if (k === 9)
            osh(p);
        else if ([2, 3, 6, 7].includes(k))
            monument(p, k);
        else
            country(p, k);
    }
    function bus(p, x, z, c, d) {
        let a = rise(p, x, z, d);
        shade(a, 0, 0, 15, 5.5, 0.103);
        box(a, 0, 1.66, 0, 8.8, 2.45, 2.48, c);
        box(a, 0, 2.14, 0, 8.86, 1.45, 2.52, '#122c40');
        box(a, 0, 2.93, 0, 8.9, 0.16, 2.55, cream);
        box(a, -0.4, 3.09, 0, 4.9, 0.23, 1.64, '#abbac5');
        for (let i = 0; i < 11; i++)
            box(a, -2.42 + i * 0.39, 3.21, 0, 0.12, 0.034, 1.22, ink);
        for (let f of [-1, 1]) {
            box(a, 0, 1.24, f * 1.25, 8.8, 0.115, 0.034, cream);
            for (let i = 0; i < 9; i++)
                box(a, -3.88 + i * 0.96, 2.18, f * 1.27, 0.86, 1.14, 0.03, i % 3 === 0 ? '#31526b' : '#3b6982');
            for (let k of [-1, 1]) {
                let wheel = Group(a, 2.72 * k, 0.66, f * 1.24);
                for (let [r, depth, offset, hue] of [
                    [1.21, 0.41, 0, '#1d2530'],
                    [0.8, 0.43, 0, '#aec5ce'],
                    [0.4, 0.48, 0, ink],
                ])
                    cyl(wheel, 0, 0, offset, r, depth, hue).rotation.x = PI / 2;
                for (let i = 0; i < 7; i++)
                    rod(wheel, 0.29 * sin(i * 0.898), 0.29 * cos(i * 0.898), 0, 0.29 * sin(i * 0.898), 0.29 * cos(i * 0.898), f * 0.23, 0.088, ink);
            }
            for (let i of [0.12, 3.75]) {
                box(a, i, 1.62, f * 1.307, 1.06, 2.31, 0.052, '#142532');
                for (let j of [-1, 1])
                    box(a, i + j * 0.25, 1.66, f * 1.34, 0.416, 2.01, 0.04, glass);
            }
            box(a, 4.42, 0.9, f * 0.89, 0.09, 0.21, 0.46, '#ffec98', true);
            glow(a, 4.55, 0.9, f * 0.89, '#ffe6a4', 1.44);
            box(a, 4.44, 1.94, f * 0.56, 0.035, 1.13, 1.06, '#39617a');
            rod(a, 4.05, 2.68, f * 1.21, 4.6, 2.61, f * 1.61, 0.078, ink);
            box(a, 4.6, 2.39, f * 1.61, 0.21, 0.54, 0.18, ink);
        }
        caption(a, '01   ЦЕНТР', 4.47, 2.68, 0, 2.1, 0.34, '#ffbf47', '#0f1922').rotation.y = PI / 2;
        box(a, 4.41, 0.59, 0, 0.11, 0.18, 2.45, cream);
    }
    function transport(p) {
        base(p, '#969eaa');
        street(p, 4.9, 4.5);
        traffic(p, 4.9);
        box(p, 0, 0.04, -0.81, 24, 0.08, 6, asphalt);
        for (let i = 0; i < 8; i++)
            box(p, -10 + i * 2.81, 0.09, 1.44, 1.34, 0.02, 0.08, '#fffedf');
        let m = moving(p, 0, 0, 0, (a, t, s) => (a.position.x = -5.6 + 7.23 * smooth((s - 0.13) / 3.06)));
        bus(m, 0, -0.39, '#179642', 0.07);
        bus(p, -6.42, -5.64, '#1e9745', 0.3);
        for (let x of [0.3, 4, 8]) {
            box(p, x, 1.77, -6.59, 0.19, 3.6, 0.22, ink);
            box(p, x, 1.53, -5.04, 1.01, 3, 0.24, ink);
        }
        box(p, 4, 3.66, -5.62, 10.7, 0.35, 4.11, cream);
        box(p, 4, 3.5, -3.56, 10.7, 0.11, 0.08, cyan, true);
        caption(p, 'АЯЛДАМА', 4, 4.14, -4.35, 4.4, 0.74);
        for (let x of [-10.6, -7.47, 9.46, 11])
            tree(p, x, 1.68, 1.56, true);
        for (let i = 0; i < 6; i++)
            lamp(p, -10 + i * 4, 7.55, 2.3);
    }
    let accent, cache = [], run = 0, w, h, spin = 0, yaw = 0, zoom3 = 1, tilt = 0.46, began = 0, active = false;
    function pack(g) {
        g.updateWorldMatrix(true, true);
        let inv = g.matrixWorld.clone().invert(), bins = new Map();
        function gather(obj) {
            for (let c of [...obj.children]) {
                if (c.userData.live) {
                    pack(c);
                    continue;
                }
                if (c.isGroup) {
                    gather(c);
                    continue;
                }
                if (!c.isMesh || c.userData.custom)
                    continue;
                const key = c.geometry.id + '|' + c.material.id;
                if (!bins.has(key))
                    bins.set(key, { geo: c.geometry, m: c.material, items: [], shadow: false });
                let bin = bins.get(key);
                bin.items.push(inv.clone().multiply(c.matrixWorld));
                bin.shadow ||= c.castShadow;
                c.removeFromParent();
            }
        }
        gather(g);
        for (let { geo, m, items, shadow } of bins.values()) {
            let a;
            if (items.length > 1) {
                a = new T.InstancedMesh(geo, m, items.length);
                items.forEach((it, i) => a.setMatrixAt(i, it));
                a.instanceMatrix.needsUpdate = true;
            }
            else {
                a = new T.Mesh(geo, m);
                a.matrix.copy(items[0]);
                a.matrixAutoUpdate = false;
            }
            a.castShadow = shadow;
            a.receiveShadow = !m.isMeshBasicMaterial;
            g.add(a);
        }
    }
    function prepare(k, key = 8) {
        const slot = k === 0 ? 'p' + key : 'c' + k;
        if (cache[slot])
            return cache[slot];
        let prev = motions;
        motions = [];
        seed = 334 + key * 81 + k;
        accent = ['#6ea69a', '#7094b0', '#ca8873', '#ba9668', '#947eb3'][k];
        let model = Group(world);
        [(p) => renderPlace(p, key), estate, arena, transport, office][k](model);
        pack(model);
        model.visible = false;
        cache[slot] = { model, motions };
        motions = prev;
        return cache[slot];
    }
    function estate(p) {
        base(p, '#829563');
        street(p, 5.82);
        traffic(p, 5.82);
        for (let i = 0; i < 6; i++) {
            let x = -9.66 + i * 3.84;
            tower(p, x, -5.2, 3.21, 2.91, 3.4 + (i % 3) * 1.57, ['#ded2be', '#bd8662', '#dbd9cd'][i % 3], i * 0.08, false);
        }
        for (let f of [-1, 1]) {
            let g = Group(p, 7.85 * f, 0, 0.61);
            g.rotation.y = f * 0.25;
            tower(g, 0, 0, 5.39, 2.87, 3.93, '#d8bb91', 0.26);
            for (let j = 0; j < 15; j++)
                tree(p, f * (3 + rnd() * 8.6), 2.44 + rnd() * 1.71, 0.62 + rnd() * 0.81);
            for (let i = 0; i < 6; i++)
                lamp(p, f * (1.74 + i * 1.69), 4.27, 1.43);
        }
        flat(p, 0, 0.04, 0.2, 6.63, 4.07, '#cba273');
        for (let i = 0; i < 5; i++)
            car(p, -2 + i, 3.26, i % 2 ? cream : '#315788', PI / 2);
        for (let i = -1; i <= 1; i++)
            house(p, 2.21 * i, -0.24, 0.85, '#547577', 1.43);
        for (let i = 0; i < 16; i++)
            poplar(p, -11 + i * 1.46, 7.52, 1.24 + rnd() * 0.6);
    }
    function refresh() {
        w = el.clientWidth;
        h = el.clientHeight;
        if (!w || !h)
            return;
        rend.setSize(w, h, false);
        let port = w / h < 1.22 || w < 670;
        cam3.setViewOffset(w, h, port ? 0 : -w * 0.102, port ? -h * 0.083 : h * 0.067, w, h);
        if (active)
            draw(performance.now());
    }
    function draw(now) {
        const still = reduce.matches, s = still ? 4 : Math.max(0, (now - began) / 1000), t = s + 2.1;
        for (let m of motions)
            m(t, s);
        yaw += (spin - yaw) * (still ? 1 : 0.16);
        let port = w / h < 1.22 || w < 670;
        const a = yaw + 0.29 + 0.146 * sin(0.42 * s - 0.8) - 0.34 * (1 - smooth(s / 2)), b = tilt + 0.09 * (1 - smooth(s / 1.8));
        let r = ((kind === 2 ? 1.09 : 1) *
            (port ? Math.max(47, (56 * h) / w) : Math.max(40.5, (72 * h) / w)) *
            (1.19 - 0.19 * smooth(s / 1.72))) /
            zoom3;
        let y = kind === 3 ? 1.54 : kind === 2 ? 1.61 : kind === 1 ? 2.45 : kind === 0 && [1, 4, 5].includes(lastKey) ? 1.72 : 2.57;
        cam3.position.set(r * sin(a) * cos(b), r * sin(b) + y, r * cos(a) * cos(b));
        cam3.lookAt(0, y, 0);
        rend.render(world, cam3);
    }
    function loop(t) {
        if (!active)
            return;
        draw(t);
        if (!reduce.matches)
            run = requestAnimationFrame(loop);
    }
    function hide() {
        active = false;
        cancelAnimationFrame(run);
        if (root)
            root.visible = false;
    }
    let lastKey = 8;
    function show(k, key = lastKey) {
        hide();
        lastKey = key;
        let slot = prepare(k, key);
        kind = k;
        root = slot.model;
        motions = slot.motions;
        root.visible = active = true;
        began = performance.now();
        spin = yaw = 0;
        zoom3 = 1;
        tilt = k === 2 ? 0.62 : k === 0 ? 0.382 : 0.43;
        refresh();
        if (!reduce.matches)
            run = requestAnimationFrame(loop);
    }
    let drag;
    el.onpointerdown = (e) => {
        stop();
        el.setPointerCapture(e.pointerId);
        drag = [e.clientX, e.clientY, spin, tilt];
    };
    el.onpointermove = (e) => {
        if (!drag)
            return;
        spin = drag[2] - (e.clientX - drag[0]) * 0.008;
        tilt = clamp(drag[3] + (e.clientY - drag[1]) * 0.004, 0.12, 1.34);
        if (reduce.matches)
            draw(performance.now());
    };
    el.onlostpointercapture = () => (drag = null);
    el.onwheel = (e) => {
        e.preventDefault();
        zoom3 = clamp(zoom3 * Math.exp(-e.deltaY * 0.001), 0.72, 1.65);
        if (reduce.matches)
            draw(performance.now());
    };
    new ResizeObserver(refresh).observe(el);
    reduce.addEventListener('change', () => {
        if (active)
            show(kind);
    });
    function dispose() {
        hide();
        rend.dispose();
        rend.forceContextLoss();
    }
    return { show, hide, prepare, dispose };
};
