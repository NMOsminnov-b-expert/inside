const VS = `attribute vec2 p;uniform mat4 m;uniform sampler2D h,z;uniform float sel,lift;varying vec2 v;
void main(){v=p;float e=texture2D(h,p).r;float id=floor(texture2D(z,p).g*255./30.+.5);
float y=e*.11+(id==sel&&id>0.?lift:0.);
gl_Position=m*vec4((p.x-.5)*a0,y,(p.y-.5),1.);}`.replace('a0', 'ASP');
const FS = `precision highp float;uniform sampler2D h,z;uniform float sel,pick,t,lift;uniform vec2 px;uniform vec3 sun;varying vec2 v;
vec3 C(float i){if(i<1.5)return vec3(1.,.42,.42);if(i<2.5)return vec3(1.,.71,.28);if(i<3.5)return vec3(.72,.9,.3);if(i<4.5)return vec3(.3,.86,.5);if(i<5.5)return vec3(.3,.82,1.);if(i<6.5)return vec3(.62,.55,1.);return vec3(1.,.5,.85);}
float R(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(R(i),R(i+vec2(1.,0.)),f.x),mix(R(i+vec2(0.,1.)),R(i+vec2(1.,1.)),f.x),f.y);}
float F(vec2 p){return .55*N(p)+.3*N(p*2.1+3.)+.15*N(p*4.3+7.);}
float H(vec2 q){return texture2D(h,q).r;}float I(vec2 q){return floor(texture2D(z,q).g*255./30.+.5);}
void main(){float id=I(v);if(pick>.5){gl_FragColor=vec4(id/8.,0.,0.,1.);return;}
float e=H(v);vec3 n=normalize(vec3((H(v-vec2(px.x,0.))-H(v+vec2(px.x,0.)))*15.,1.,(H(v-vec2(0.,px.y))-H(v+vec2(0.,px.y)))*15.));
float d=clamp(dot(n,sun),0.,1.);float slope=1.-n.y;
vec3 c=mix(vec3(.24,.40,.19),vec3(.47,.50,.27),smoothstep(.12,.26,e));
c=mix(c,vec3(.46,.40,.33),smoothstep(.26,.42,e));c=mix(c,vec3(.38,.36,.36),smoothstep(.3,.5,slope*3.));
float snow=smoothstep(.47,.58,e+slope*-.25+sin(v.x*90.)*.01);c=mix(c,vec3(.95,.97,1.),snow);
c*=.28+1.05*d;
float w=texture2D(z,v).b;if(w>.5&&id>0.){float tt=t*.4;vec2 g=v*vec2(150.,86.);
float e0=.04;float h0=F(g+vec2(tt,tt*.6));vec2 q=vec2(F(g+vec2(e0,0.)+vec2(tt,tt*.6))-h0,F(g+vec2(0.,e0)+vec2(tt,tt*.6))-h0)/e0;
q+=vec2(F(g*2.7-vec2(tt*1.6,0.))-.5,F(g*2.7+vec2(0.,tt*1.4))-.5)*.5;
vec3 nw=normalize(vec3(q.x*.22,1.,q.y*.22));float sh=0.,de=0.;for(int i=0;i<12;i++){float a=float(i)*.5236;float r=mod(float(i),3.)+1.;float o=1.-step(.5,texture2D(z,v+vec2(cos(a),sin(a))*px*r*6.).b);de+=o/12.;if(r<1.5)sh=max(sh,o);}
vec3 V=normalize(vec3(.0,.8,.6));float sp=pow(max(dot(reflect(-sun,nw),V),0.),220.);float fr=.04+.96*pow(1.-max(dot(nw,V),0.),5.);
c=mix(vec3(.012,.1,.2),vec3(.05,.34,.42),smoothstep(0.,.75,de));c=mix(c,vec3(.5,.66,.82),clamp(fr*1.6,0.,.6));c+=vec3(1.,.97,.9)*sp*2.2;
c=mix(c,vec3(.75,.85,.82),sh*.5*smoothstep(.45,.7,F(v*vec2(420.,240.)+vec2(0.,t*.35))));}
else{float cl=sin(v.x*17.+t*.05)*sin(v.y*23.-t*.04)+.5*sin(v.x*41.-t*.07+v.y*29.);c*=1.-.28*smoothstep(.45,1.,cl);float gr=sin(v.x*900.)*sin(v.y*700.)*.025;c+=gr;}
if(id<.5)c=mix(vec3(.03,.06,.09),c*.42,.55);else c=mix(c,vec3(.55,.68,.82),(1.-v.y)*.14);
float b=0.,o=id;for(int i=0;i<4;i++){float a=float(i)*1.5708;float q=I(v+vec2(cos(a),sin(a))*px*2.4);if(q!=id){b=1.;if(q==sel||o<.5)o=q;}}
if(b>.5)c=mix(c,o==sel?min(C(o)*1.35+.15,vec3(1.)):C(o),o==sel?1.:.85);
if(id==sel&&id>0.)c+=C(id)*.2*(.7+.3*sin(t*2.5));
float f=smoothstep(0.,.09,v.x)*smoothstep(0.,.09,1.-v.x)*smoothstep(0.,.1,v.y)*smoothstep(0.,.1,1.-v.y);
gl_FragColor=vec4(c*f,f);}`;
const HOME = 1.4;
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
        o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; };
const persp = (f, asp) => { const k = 1 / Math.tan(f / 2), n = 0.05, x = 30; return new Float32Array([k / asp, 0, 0, 0, 0, k, 0, 0, 0, 0, (x + n) / (n - x), -1, 0, 0, (2 * x * n) / (n - x), 0]); };
const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function look(e, c) {
    const f = norm([c[0] - e[0], c[1] - e[1], c[2] - e[2]]), s = norm(cross(f, [0, 1, 0])), u = cross(s, f);
    const d = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
    return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, d(s), d(u), -d(f), 1]);
}
export function startTerrain(canvas, img, aspect, { onFrame, calm }) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!gl || !gl.getExtension('OES_element_index_uint'))
        return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS.replace('ASP', aspect.toFixed(3))));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS))
        return null;
    gl.useProgram(pr);
    const N = 560, M = Math.round(N / aspect), verts = new Float32Array((N + 1) * (M + 1) * 2), idx = new Uint32Array(N * M * 6);
    let k = 0;
    for (let y = 0; y <= M; y++)
        for (let x = 0; x <= N; x++) {
            verts[k++] = x / N;
            verts[k++] = y / M;
        }
    k = 0;
    for (let y = 0; y < M; y++)
        for (let x = 0; x < N; x++) {
            const a = y * (N + 1) + x, b = a + 1, c = a + N + 1, d = c + 1;
            idx.set([a, c, b, b, c, d], k);
            k += 6;
        }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const ap = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(ap);
    gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    const tex = (unit, filter) => {
        const x = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, x);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
            gl.texParameteri(gl.TEXTURE_2D, p, v);
    };
    tex(0, gl.LINEAR);
    tex(1, gl.NEAREST);
    const u = (n) => gl.getUniformLocation(pr, n);
    gl.uniform1i(u('h'), 0);
    gl.uniform1i(u('z'), 1);
    gl.uniform2f(u('px'), 1 / img.width, 1 / img.height);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const fbo = gl.createFramebuffer(), ct = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, ct);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const db = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, db);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 256, 256);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ct, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, db);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const cam = { x: 0, z: 0, d: HOME, tx: 0, tz: 0, td: HOME };
    let sel = 0, lift = 0, raf = 0, mvp = null, t0 = performance.now();
    const size = () => { const r = Math.min(2, devicePixelRatio || 1); canvas.width = canvas.clientWidth * r; canvas.height = canvas.clientHeight * r; };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const draw = (w, h) => { gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0); };
    function frame(now) {
        const s = (now - t0) / 1000, e = calm ? 1 : 0.035;
        cam.x += (cam.tx - cam.x) * e;
        cam.z += (cam.tz - cam.z) * e;
        cam.d += (cam.td - cam.d) * e;
        lift += (0.018 - lift) * 0.08;
        const a = calm ? 0 : Math.sin(s * 0.13) * 0.1;
        const eye = [cam.x + Math.sin(a) * cam.d * 0.5, cam.d * 0.8, cam.z + Math.cos(a) * cam.d * 0.68];
        mvp = mul(persp(0.72, canvas.width / canvas.height), look(eye, [cam.x, 0, cam.z + 0.06]));
        gl.uniformMatrix4fv(u('m'), false, mvp);
        gl.uniform1f(u('sel'), sel);
        gl.uniform1f(u('lift'), lift);
        gl.uniform1f(u('t'), s);
        gl.uniform1f(u('pick'), 0);
        const l = calm ? 0.9 : 0.9 + s * 0.04;
        gl.uniform3fv(u('sun'), norm([Math.cos(l), 0.62, Math.sin(l)]));
        draw(canvas.width, canvas.height);
        onFrame?.(project);
        raf = requestAnimationFrame(frame);
    }
    function project(x, y) {
        if (!mvp)
            return null;
        const P = [(x - 0.5) * aspect, 0.05, y - 0.5, 1];
        const c = [0, 1, 2, 3].map((r) => mvp[r] * P[0] + mvp[r + 4] * P[1] + mvp[r + 8] * P[2] + mvp[r + 12]);
        return [(c[0] / c[3] + 1) / 2 * canvas.clientWidth, (1 - c[1] / c[3]) / 2 * canvas.clientHeight];
    }
    raf = requestAnimationFrame(frame);
    return {
        focus(x, y, d) { cam.tx = (x - 0.5) * aspect * (d ? 1 : 0); cam.tz = (y - 0.5) * (d ? 1 : 0); cam.td = d || HOME; },
        select(id) { if (id !== sel)
            lift = 0; sel = id; },
        pick(cx, cy) {
            if (!mvp)
                return 0;
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.uniform1f(u('pick'), 1);
            gl.disable(gl.BLEND);
            draw(256, 256);
            const px = new Uint8Array(4);
            gl.readPixels(Math.floor((cx / canvas.clientWidth) * 256), Math.floor((1 - cy / canvas.clientHeight) * 256), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.enable(gl.BLEND);
            return Math.round((px[0] / 255) * 8);
        },
        stop() { cancelAnimationFrame(raf); ro.disconnect(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
    };
}
