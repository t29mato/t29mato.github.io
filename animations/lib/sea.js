// A small surf-zone renderer. World units are metres: +X is south along the
// beach, +Z is toward the shore, so looking out to sea north is on the left.
//
// The swell is not decoration. Crest arrival time is solved over the real
// depth field (eikonal equation, c = sqrt(g h)), so crests slow, bend and bunch
// up where the bottom says they should; they break where height passes 0.78 of
// depth; and they run at real speed.
import * as THREE from './three.module.min.js';
export { THREE };
const g = 9.81, { min, max, abs, sqrt, floor, exp, sin, cos, PI, hypot } = Math;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); return hypot(x - a[0] - dx * u, z - a[1] - dz * u); };

const NOISE = `
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}`;
const h1 = n => { const v = sin(n * 127.1) * 43758.5453; return v - floor(v); };
const n1 = x => { const i = floor(x); let f = x - i; f = f * f * (3 - 2 * f); return lerp(h1(i), h1(i + 1), f); };
// Wind sea on top of the swell: [length m, amplitude m, heading off the swell, phase]
const CHOP = [[17, .085, .5, 0], [12.4, .075, -.7, 1.7], [9.1, .066, .15, 4.1], [6.7, .05, 1.05, 2.2], [5.2, .042, -.35, 5.3], [3.9, .032, .75, .6], [2.9, .024, -1.1, 3.3], [2.1, .017, .3, 2.9]].map(([L, a, h, ph], i) => { const k = 2 * PI / L; return { a, kx: sin(h) * k, kz: cos(h) * k, w: sqrt(g * k), ph }; });
const WAVE = NOISE + `
uniform float uT,uP,uWall,uChop;uniform sampler2D uF,uG,uN;uniform vec4 uB;uniform vec3 uEdge;
const vec4 CK[8]=vec4[8](${CHOP.map(c => `vec4(${[c.kx, c.kz, c.w, c.ph].map(v => v.toFixed(5)).join(',')})`).join(',')});const float CA[8]=float[8](${CHOP.map(c => c.a.toFixed(4)).join(',')});
vec4 bi(sampler2D s,vec2 p){ivec2 n=textureSize(s,0);vec2 q=clamp((p-uB.xy)/uB.z,vec2(0.),vec2(n)-1.001),f=fract(q);ivec2 i=ivec2(q);return mix(mix(texelFetch(s,i,0),texelFetch(s,i+ivec2(1,0),0),f.x),mix(texelFetch(s,i+ivec2(0,1),0),texelFetch(s,i+ivec2(1,1),0),f.x),f.y);}
// T arrival, H height, b broken, d depth - continued as plane waves outside the solved box
vec4 field(vec2 p){vec2 hi=uB.xy+uB.z*vec2(textureSize(uF,0)-1),c=vec2(clamp(p.x,uB.x,hi.x),max(p.y,uB.y));vec4 f=bi(uF,c);f.x+=uEdge.x*(p.x-c.x)+uEdge.y*(p.y-c.y);return f;}
vec3 chop(vec2 p,float fade){vec3 o=vec3(0.);float gust=.45+1.1*texture2D(uN,p*.0085+uWall*.0016).r,wp=(texture2D(uN,p*.013+.37).r-.5)*3.2;for(int i=0;i<8;i++){vec4 k=CK[i];float a=CA[i]*uChop*gust*smoothstep(0.,1.,fade*float(9-i)),q=k.x*p.x+k.y*p.y-k.z*uWall+k.w+wp*float(i+2),s=sin(q);o+=a*vec3(s,cos(q)*k.x,cos(q)*k.y);}return o;}
// x: height, y: d(height)/d(tau), z: tau seconds since the crest passed, w: crest shape
vec4 wave(float T,float H,float b,vec2 p){
  float q=(uT-T)/uP,n=floor(q+.5),tau=(q-n)*uP;
  float m=.72+.5*n1(p.x/70.+n*7.3);
  float wf=mix(2.1,.5,b),wb=mix(2.3,1.45,b),w=tau<0.?wf:wb,e=exp(-tau*tau/(w*w));
  float bk=tau>0.?b*.28*exp(-tau/2.4)*(1.-e):0.;
  return vec4(H*m*(e+bk-.2),H*m*(-2.*tau/(w*w))*e,tau,e);
}
float roller(float tau,float b,float H,vec2 p){float edge=-.6+.35*(n1(p.x*.31)-.5)+1.5*(texture2D(uN,p*.052).r-.5)+.7*(texture2D(uN,p*.21).r-.5);return b*smoothstep(edge-.12,edge+.14,tau)*exp(-max(tau-.35,0.)/1.25)*smoothstep(.12,.45,H);}
float puff(vec2 p){return texture2D(uN,p*.043+vec2(uWall*.006,-uWall*.011)).r*.6+texture2D(uN,p*.115-vec2(uWall*.02,uWall*.013)).r*.3+texture2D(uN,p*.31+uWall*.021).r*.13;}`;

function noiseTexture(size = 256) {
  const r = rng(7), d = new Uint8Array(size * size * 4);
  const oct = [4, 8, 16, 32, 64].map(n => ({ n, v: Float32Array.from({ length: n * n }, r) }));
  const val = (o, u, v) => { const x = u * o.n, y = v * o.n, i = floor(x), j = floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const p = (k, l) => o.v[(l % o.n) * o.n + k % o.n]; return lerp(lerp(p(i, j), p(i + 1, j), a), lerp(p(i, j + 1), p(i + 1, j + 1), a), b); };
  const cells = 14, pt = Array.from({ length: cells * cells }, () => [r(), r()]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, k = (y * size + x) * 4;
    let f = 0, a = .5; for (const o of oct) { f += a * val(o, u, v); a *= .55; }
    const wu = u + .11 * val(oct[1], v, u) + .05 * val(oct[2], u, v) + .02 * val(oct[3], v, u), wv = v + .11 * val(oct[1], u, v) + .05 * val(oct[2], v, u) + .02 * val(oct[3], u, v);
    const cx = wu * cells, cy = wv * cells; let d1 = 9, d2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const ix = floor(cx) + i, iy = floor(cy) + j, p = pt[((iy + cells) % cells) * cells + (ix + cells) % cells];
      const q = hypot(ix + p[0] - cx, iy + p[1] - cy); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q;
    }
    d[k] = 255 * clamp(f); d[k + 1] = 255 * (1 - clamp((d2 - d1) * 1.7)); d[k + 2] = 255 * val(oct[4], u, v); d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

const SKY = `
uniform vec3 uZen,uHor,uSun,uSunC;
vec3 sky(vec3 d){float y=max(d.y,0.);vec3 c=mix(uHor,uZen,pow(y,.48));float s=max(dot(d,uSun),0.);return c+uSunC*(pow(s,6.)*.16+pow(s,90.)*.35);}`;

export class World {
  constructor({ canvas, labels, look, bounds, cell = 3, depth, solid = () => 0, churn = () => 0, heavy = null, period, H0, sx, xs, zs, focus = [0, 0] }) {
    Object.assign(this, { canvas, labelBox: labels, bounds, cell, depth, period, H0, sx });
    this.pool = new Map(); this.time = 0;
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = look.exposure || 1;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(45, 1, .3, 9000);
    const C = c => new THREE.Color(c), sun = new THREE.Vector3(...look.sun).normalize();
    this.noise = noiseTexture();
    this.u = { uChop: { value: look.chop ?? 1 }, uF: { value: null }, uG: { value: null }, uB: { value: new THREE.Vector4() }, uEdge: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector4() }, uT: { value: 0 }, uP: { value: period }, uN: { value: this.noise }, uZen: { value: C(look.zenith) }, uHor: { value: C(look.horizon) }, uSun: { value: sun }, uSunC: { value: C(look.sunColor) }, uFog: { value: look.fog }, uDeep: { value: C(look.deep) }, uShal: { value: C(look.shallow) }, uGlow: { value: C(look.glow) }, uCloud: { value: look.cloud }, uWall: { value: 0 } };
    this.scene.fog = new THREE.FogExp2(look.horizon, look.fog);
    const L = this.sunLight = new THREE.DirectionalLight(look.sunColor, look.sunPower || 2.4); this.sunDir = sun;
    L.castShadow = true; L.shadow.mapSize.set(2048, 2048); const sc = L.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.far = 400; L.shadow.normalBias = .15;
    this.scene.add(L, L.target, new THREE.HemisphereLight(look.zenith, look.ground || '#8d8672', look.hemi || 1.5));
    const fill = new THREE.DirectionalLight(look.horizon, look.fill ?? 1.1); fill.position.set(-sun.x, .35, -sun.z); this.scene.add(fill);
    this.heavy = heavy; this.solve(solid); this.buildSky(); this.buildSea(churn, look);
    this.trails = [];
    this.resize = this.resize.bind(this); new ResizeObserver(this.resize).observe(canvas); this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || 2, h = this.canvas.clientHeight || 2; this.w = w; this.h = h;
    this.renderer.setPixelRatio(min(devicePixelRatio || 1, w < 800 ? 2 : 1.75) * (this.quality ?? 1)); this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }
  // Fast sweeping over the depth field, fed by a plane swell at the seaward
  // edge and along the up-swell side.
  solve(solid) {
    const { x0, x1, z0, z1 } = this.bounds, s = this.cell, nx = this.nx = floor((x1 - x0) / s) + 1, nz = this.nz = floor((z1 - z0) / s) + 1, N = nx * nz;
    const c = d => sqrt(g * max(.35, d)), D = new Float32Array(N), T = new Float32Array(N).fill(1e6), F = new Float32Array(N), Hh = new Float32Array(N), B = new Float32Array(N), K = new Float32Array(N), open = new Float32Array(N);
    const c0 = this.c0 = c(this.depth((x0 + x1) / 2, z0)), p = this.p = this.sx / c0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * s, z = z0 + j * s, k = j * nx + i; D[k] = this.depth(x, z); K[k] = solid(x, z); F[k] = K[k] ? 30 : 1 / c(D[k]); }
    for (let i = 0; i < nx; i++) { let a = 0; for (let j = 0; j < nz; j++) { const k = j * nx + i, f = 1 / c(D[k]); if (j) a += s * sqrt(max(1e-4, f * f - p * p)); open[k] = p * (x0 + i * s) + a; } }
    const e = this.sx < 0 ? nx - 1 : 0;
    for (let i = 0; i < nx; i++) T[i] = open[i];
    for (let j = 0; j < nz; j++) T[j * nx + e] = open[j * nx + e];
    for (let pass = 0; pass < 3; pass++) for (let dir = 0; dir < 4; dir++) {
      const sxn = dir & 1, szn = dir & 2;
      for (let a = 1; a < nz; a++) { const j = szn ? nz - a : a; if (j < 1) continue; for (let b = 0; b < nx; b++) {
        const i = sxn ? nx - 1 - b : b; if (i === e) continue; const k = j * nx + i;
        const u = min(i ? T[k - 1] : 1e6, i < nx - 1 ? T[k + 1] : 1e6), v = min(T[k - nx], j < nz - 1 ? T[k + nx] : 1e6), f = F[k] * s;
        const t = abs(u - v) >= f ? min(u, v) + f : (u + v + sqrt(2 * f * f - (u - v) * (u - v))) / 2; if (t < T[k]) T[k] = t;
      } }
    }
    // Inside a structure no wave ever arrives. Carry the times outside inward, or
    // the surface tears along its edge where neighbouring vertices disagree.
    const known = Uint8Array.from(K, v => v ? 0 : 1);
    for (let left = true, n = 0; left && n < 80; n++) {
      left = false; const add = [];
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; if (known[k]) continue; left = true; let a = 0, c = 0; for (const q of [k - 1, k + 1, k - nx, k + nx]) if (known[q]) { a += T[q]; c++; } if (c) add.push([k, a / c]); }
      for (const [k, v] of add) { T[k] = v; known[k] = 1; }
    }
    const d0 = max(1, D[0]);
    for (let k = 0; k < N; k++) {
      const d = max(.12, D[k]), sh = this.H0 * Math.pow(d0 / d, .25), lee = 1 - .75 * smooth(.6, 4, T[k] - open[k]);
      B[k] = smooth(.62, .95, sh * lee / d); Hh[k] = min(sh * lee, max(.28, d * .82));
      if (D[k] < 0) Hh[k] = .3 * smooth(-1.4, 0, D[k]);
      // heavy(x, z) -> [height factor, breaking]: water known to break harder than depth alone says
      else if (this.heavy) { const [m, b] = this.heavy(x0 + (k % nx) * s, z0 + floor(k / nx) * s); Hh[k] *= m; B[k] = max(B[k], b); }
    }
    this.F = { D, T, H: Hh, B, K };
  }
  sample(A, x, z) {
    const { x0, z0 } = this.bounds, s = this.cell, u = clamp((x - x0) / s, 0, this.nx - 1.001), v = clamp((z - z0) / s, 0, this.nz - 1.001), i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * this.nx + i;
    return lerp(lerp(A[k], A[k + 1], a), lerp(A[k + this.nx], A[k + this.nx + 1], a), b);
  }
  arrival(x, z) {
    const { x0, x1, z0 } = this.bounds, cx = clamp(x, x0, x1), cz = max(z, z0);
    return this.sample(this.F.T, cx, cz) + this.p * (x - cx) + (z - cz) * sqrt(1 / (this.c0 * this.c0) - this.p * this.p);
  }
  waveAt(x, z, t = this.time) {
    const T = this.arrival(x, z), H = this.sample(this.F.H, x, z), b = this.sample(this.F.B, x, z), P = this.period, q = (t - T) / P, n = floor(q + .5), tau = (q - n) * P, m = .72 + .5 * n1(x / 70 + n * 7.3);
    const w = tau < 0 ? lerp(2.1, .5, b) : lerp(2.3, 1.45, b), e = exp(-tau * tau / (w * w)), bk = tau > 0 ? b * .28 * exp(-tau / 2.4) * (1 - e) : 0;
    let c = 0; for (const k of CHOP) c += k.a * sin(k.kx * x + k.kz * z - k.w * this.u.uWall.value + k.ph); return { h: H * m * (e + bk - .2) + c * this.u.uChop.value * smooth(0, 1.4, this.sample(this.F.D, x, z)), tau, b, H, n };
  }
  // The surface as drawn: the crest leans ahead of its base and carries foam on top.
  height(x, z) {
    const w = this.waveAt(x, z); if (!(w.b > .03) || w.tau < -2.2 || w.tau > 3) return w.h;
    const T = this.F.T, gx = this.sample(T, x + 1.5, z) - this.sample(T, x - 1.5, z), gz = this.sample(T, x, z + 1.5) - this.sample(T, x, z - 1.5), l = hypot(gx, gz) || 1, lean = w.b * w.H * 1.1;
    let h = w.h; for (const k of [.5, 1]) { const q = this.waveAt(x - gx / l * lean * k, z - gz / l * lean * k); h = max(h, lerp(w.h, q.h, smooth(1.4, -.4, w.tau))); }
    return h + w.b * w.H * .26 * smooth(-1, -.45, w.tau) * exp(-max(w.tau - .35, 0) / 1.25) * smooth(.12, .45, w.H);
  }
  // The most the water could reach near a point; what a camera has to clear.
  roof(x, z) { let h = -9; for (const [a, b] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const w = this.waveAt(x + a, z + b); h = max(h, w.h + w.b * w.H * .55 * smooth(-1.4, -.5, w.tau) * smooth(3, .6, w.tau)); } return h; }
  buildSky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: SKY + `uniform sampler2D uN;uniform float uCloud,uWall;varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=sky(n);
      if(n.y>.01){vec2 q=n.xz/(n.y+.12);float a=texture2D(uN,q*.045+uWall*.0006).r,b=texture2D(uN,q*.13+a*.1-uWall*.0009).r;float k=smoothstep(.62-uCloud*.45,1.05-uCloud*.4,a*.72+b*.5);
      vec3 lit=mix(uHor*1.06,vec3(1.),.35)+uSunC*.12;c=mix(c,mix(lit,uZen*.72+uHor*.3,smoothstep(.45,.8,b)*.75),k*smoothstep(.01,.16,n.y)*.9);}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    const s = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), m); s.frustumCulled = false; s.renderOrder = -10; this.scene.add(s);
  }
  buildSea(churn, look) {
    const { nx, nz, F } = this, { x0, z0 } = this.bounds, s = this.cell, A = new Float32Array(nx * nz * 4), G = new Float32Array(nx * nz * 4);
    for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) {
      A.set([F.T[k], F.H[k], F.B[k], F.D[k]], k * 4); const i0 = max(0, i - 1), i1 = min(nx - 1, i + 1), j0 = max(0, j - 1), j1 = min(nz - 1, j + 1);
      G.set([clamp((F.T[j * nx + i1] - F.T[j * nx + i0]) / ((i1 - i0) * s), -.6, .6), clamp((F.T[j1 * nx + i] - F.T[j0 * nx + i]) / ((j1 - j0) * s), -.6, .6), churn(x0 + i * s, z0 + j * s), 0], k * 4);
    }
    const tex = a => { const t = new THREE.DataTexture(a, nx, nz, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    this.u.uF.value = tex(A); this.u.uG.value = tex(G); this.u.uB.value.set(x0, z0, s, 0); this.u.uEdge.value.set(this.p, sqrt(1 / (this.c0 * this.c0) - this.p * this.p), 0);
    const small = innerWidth < 800, na = small ? 340 : 620, nr = small ? 270 : 480, P = new Float32Array(na * nr * 3), id = new Uint32Array((na - 1) * (nr - 1) * 6);
    for (let j = 0, k = 0; j < nr; j++) for (let i = 0; i < na; i++, k++) P.set([i / (na - 1) * 2 - 1, j / (nr - 1), 0], k * 3);
    for (let j = 0, q = 0; j < nr - 1; j++) for (let i = 0; i < na - 1; i++) { const a = j * na + i; id.set([a, a + na, a + 1, a + 1, a + na, a + na + 1], q); q += 6; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(new THREE.BufferAttribute(id, 1));
    const mat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { ...this.u, uFan: this.fan = { value: new THREE.Vector4(1, 1, 5000, 0) }, uSilt: { value: new THREE.Color(look.silt || look.shallow) } },
      vertexShader: WAVE + `uniform vec4 uFan;varying vec2 vQ;varying vec3 vP;
      void main(){
        float a=uFan.w+position.x*uFan.x,v=position.y,mid=max(900.,uFan.y*6.),r=v<.0001?0.:v<.86?uFan.y*pow(mid/uFan.y,v/.86):mid*pow(uFan.z/mid,(v-.86)/.14);vec2 p=cameraPosition.xz+vec2(-sin(a),-cos(a))*r;
        vec4 f=field(p);vec4 gg=bi(uG,p);vec4 w=wave(f.x,f.y,f.z,p);float R=roller(w.z,f.z,f.y,p),near=1./(1.+r*.02);
        float y=w.x+chop(p,near).x*smoothstep(0.,1.4,f.w)*(1.-.5*R);
        y+=R*f.y*(puff(p*1.6)-.42)*1.15;
        y+=gg.z*(puff(p*1.2+7.)-.45)*.7*smoothstep(0.,1.,f.w);
        // the crest runs ahead of its own base as it steepens
        vec2 d=gg.xy/max(length(gg.xy),.02);vec2 q=p+d*(f.z*f.y*1.15*w.w*w.w*smoothstep(1.2,-.1,w.z)*smoothstep(.3,1.2,f.y));
        vQ=p;vP=vec3(q.x,y,q.y);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`,
      fragmentShader: WAVE + SKY + `
      uniform float uFog;uniform vec3 uDeep,uShal,uGlow,uSilt;varying vec2 vQ;varying vec3 vP;
      float tx(vec2 p){return texture2D(uN,p).r;}
      float rip(vec2 q){return tx(q*.071+vec2(uWall*.016,-uWall*.011))*1.1+tx(q*vec2(.19,.24)-vec2(uWall*.03,uWall*.041))*.46+tx(q*.61+uWall*.06)*.15+tx(q*1.9-uWall*.11)*.045;}
      void main(){
        vec2 q=vQ;vec4 f=field(q),gg=bi(uG,q);float H=f.y,b=clamp(f.z,0.,1.),dep=f.w;vec4 w=wave(f.x,H,b,q);float tau=w.z;
        vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;float near=1./(1.+dist*.035),fd=1./(1.+dist*.014);
        float R=roller(tau,b,H,q),since=tau>0.?tau:tau+uP;
        vec3 ch=chop(q,near)*smoothstep(0.,1.4,dep);vec2 gr=-w.y*gg.xy+ch.yz;
        float e=.16+dist*.006,r0=rip(q);vec2 rg=vec2(rip(q+vec2(e,0.))-r0,rip(q+vec2(0.,e))-r0)/e;
        // ---- foam cover
        float n=tx(q*.05+uWall*.004),l=texture2D(uN,q*.052+vec2(n*.05,uWall*.003)).g,l2=texture2D(uN,q*.17-vec2(uWall*.006,n*.06)).g,l3=texture2D(uN,q*.55+vec2(n*.08,-uWall*.01)).g,f0=tx(q*.33),f1=tx(q*1.3+uWall*.02),br=tx(q*.016+3.7);
        float old=b*exp(-since/4.6)*smoothstep(-.2,.6,since)*smoothstep(-.6,.4,dep);
        float pat=l*.38+l2*.26+l3*.14*fd+n*.46+f0*.2+(br-.5)*.7;
        float lace=smoothstep(1.1-old*.8,1.44-old*.6,pat);
        float cn=gg.z*(.5+.5*exp(-since/2.8));lace=max(lace,smoothstep(1.02-cn,1.34-cn,pat)*min(1.,cn*1.5));
        float thin=smoothstep(1.02-old*.85,1.5-old*.4,pat+.1)*.35;
        float roll=R*smoothstep(.12,.42,puff(q*1.6)+R*.35);
        float col=dep+w.x+ch.x,sw=smoothstep(.36,.02,col)*smoothstep(-.5,.1,col)*(.35+.65*l2);
        float foam=clamp(max(max(roll,lace*.85),max(sw*.7,thin)),0.,1.);
        // ---- water
        vec3 N=normalize(vec3(-gr.x-rg.x*.34*fd,1.,-gr.y-rg.y*.34*fd));float far=smoothstep(200.,1500.,dist);N=normalize(mix(N,vec3(0.,1.,0.),far*.55));
        float F=.02+.98*pow(1.-max(dot(N,V),0.),5.);F=min(F,.7);vec3 rf=reflect(-V,N);rf.y=abs(rf.y);vec3 S=sky(rf);
        vec3 body=mix(uShal,uDeep,smoothstep(.6,8.,dep+w.x*.4));float silt=b*smoothstep(4.5,.8,dep)*(.55+.45*exp(-since/5.));body=mix(body,uSilt,clamp(silt*(.35+.9*br),0.,.85));body*=.84+.32*tx(q*.006);
        float lip=smoothstep(.35,1.,w.x/max(H,.2)+.2)*smoothstep(.4,1.5,H)*(1.-foam);body+=uGlow*lip*(.22+.5*max(dot(-V.xz,uSun.xz),0.));
        vec3 c=mix(body*(.66+.44*max(dot(N,uSun),0.)),S,F);c+=uSunC*pow(max(dot(reflect(-uSun,N),V),0.),mix(28.,170.,fd))*mix(.03,.65,fd*fd)*(1.-far);
        // ---- foam is a lit, lumpy volume rather than white paint
        float pe=.16+dist*.003,p0=puff(q*1.6)+f1*.05*fd;vec2 pg=vec2(puff((q+vec2(pe,0.))*1.6)+tx((q+vec2(pe,0.))*1.3+uWall*.02)*.05*fd-p0,puff((q+vec2(0.,pe))*1.6)+tx((q+vec2(0.,pe))*1.3+uWall*.02)*.05*fd-p0)/pe;
        vec3 FN=normalize(vec3(-gr.x*.8-pg.x*(.5+2.1*R),1.,-gr.y*.8-pg.y*(.5+2.1*R)));
        float lit=max(dot(FN,uSun)*.62+.38,0.),occ=mix(.8,smoothstep(.2,.62,p0),.35+.4*R)*(1.-.38*smoothstep(-.15,-.62,tau)*R);
        vec3 fc=(uHor*.46+uSunC*.52*lit)*(.52+.62*occ)*mix(vec3(.93,.95,.93),vec3(1.),R)+vec3(.03);
        c=mix(c,mix(c,fc,.5+.5*foam),smoothstep(0.,.35,foam));c=mix(c,fc,smoothstep(.3,.95,foam)*.92);
        float fg=1.-exp(-pow(dist*uFog,2.));c=mix(c,sky(normalize(vec3(-V.x,.02,-V.z))),fg);
        float a=max(smoothstep(-.02,.6,col),foam*smoothstep(-.03,.05,col));
        gl_FragColor=vec4(c,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const m = this.sea = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 2; this.scene.add(m);
  }
  // Sand, dune and hinterland from the same depth function the swell uses.
  land(xs, zs, height, color) {
    const nx = xs.length, nz = zs.length, geo = new THREE.BufferGeometry(), P = [], C = [], id = [], c = new THREE.Color();
    for (const z of zs) for (const x of xs) { const y = height(x, z); P.push(x, y, z); color(c, x, y, z); C.push(c.r, c.g, c.b); }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; id.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.setIndex(id); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    mat.onBeforeCompile = s => { s.uniforms.uN = this.u.uN; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN;varying vec3 vQ;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.8+.24*texture2D(uN,vQ.xz*.02).r+.2*texture2D(uN,vQ.xz*.21).r;diffuseColor.rgb*=mix(.62,1.,smoothstep(.15,1.1,vQ.y+texture2D(uN,vQ.xz*.03).r*.5));'); };
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; this.scene.add(m); return m;
  }
  instances(geo, mat, list, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), c = new THREE.Color();
    list.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.set(q.rx || 0, q.ry || 0, q.rz || 0); o.scale.set(q.s || 1, (q.sy || 1) * (q.s || 1), q.s || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (q.c) m.setColorAt(i, c.set(q.c)); });
    m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; this.scene.add(m); return m;
  }
  pines(list) {
    const paint = seed => {
      const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = rng(seed), lean = (r() - .3) * 90; x.lineCap = 'round';
      const at = u => [256 + lean * Math.pow(u, 1.5), 508 - u * 400]; x.strokeStyle = '#4a3b30'; for (let i = 0; i < 40; i++) { x.lineWidth = lerp(17, 5, i / 40); x.beginPath(); x.moveTo(...at(i / 40)); x.lineTo(...at((i + 1) / 40)); x.stroke(); }
      const pads = []; for (let i = 0; i < 15; i++) { const u = .36 + .64 * i / 14, [bx, by] = at(u), sd = i % 2 ? 1 : -1, L = lerp(165, 26, Math.pow((u - .36) / .64, .8)) * (.6 + .5 * r()), px = bx + sd * L * .75, py = by - 12 - r() * 22; x.lineWidth = 5; x.strokeStyle = '#43352b'; x.beginPath(); x.moveTo(bx, by + 14); x.quadraticCurveTo(bx + sd * L * .4, by + 6, px, py); x.stroke(); pads.push([px, py, L * .55 + 26], [bx + sd * L * .3, by - 16, L * .4 + 24]); }
      pads.sort((a, b) => b[1] - a[1]); for (const [px, py, w] of pads) for (let k = 0; k < 520; k++) { const a = r() * PI * 2, d = sqrt(r()), X = px + cos(a) * d * w, Y = py + sin(a) * d * w * .36, up = clamp((py - Y) / (w * .36) * .5 + .5), l = 7 + r() * 9, t = -PI / 2 + (r() - .5) * 2.3; const v = lerp(17, 34, up) + r() * 8; x.strokeStyle = `hsl(${92 + r() * 26},${24 + r() * 14}%,${v}%)`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + cos(t) * l, Y + sin(t) * l); x.stroke(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    const q = new THREE.PlaneGeometry(7.4, 7.4); q.translate(0, 3.6, 0); const q2 = q.clone(); q2.rotateY(PI / 2); const geo = merge([q, q2], true), nn = geo.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, this.sunDir.x * .5, .8, this.sunDir.z * .5);
    for (let v = 0; v < 4; v++) this.instances(geo, new THREE.MeshStandardMaterial({ map: paint(v * 17 + 5), alphaTest: .42, side: THREE.DoubleSide, roughness: 1 }), list.filter((_, i) => i % 4 === v).map((t, i) => ({ ...t, ry: (i * 2.4) % 6.28, sy: .85 + ((i * 7) % 5) * .08 })), false);
  }
  // Concrete and stone: mottled, streaked, and dark with weed where it stays wet.
  stone(opts = {}) {
    const m = new THREE.MeshStandardMaterial({ roughness: .96, ...opts }); m.onBeforeCompile = s => { s.uniforms.uN = this.u.uN; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvW=(modelMatrix*wq).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN;varying vec3 vW;').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 sa=vW.xz*.31+vW.y*.23,sb=vec2(vW.x+vW.z,vW.y)*.9;float s1=texture2D(uN,sa).r,s2=texture2D(uN,sb).r,s3=texture2D(uN,sb*vec2(1.7,.22)).r;diffuseColor.rgb*=.62+.42*s1+.3*s2;diffuseColor.rgb*=1.-.28*smoothstep(.5,.72,s3);
      float wet=smoothstep(1.7,.55,vW.y+s1*1.1);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.42,.43,.38),wet);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.06,.085,.04),smoothstep(.75,.05,vW.y+s2*.8)*.75);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.45,smoothstep(1.6,.4,vW.y));'); }; return m;
  }
  boulders(list) {
    for (let v = 0; v < 3; v++) { const geo = new THREE.IcosahedronGeometry(1, 1), p = geo.attributes.position, r = rng(v + 40), pl = Array.from({ length: 11 }, () => { const a = r() * 6.28, h = r() * 2 - 1, q = sqrt(1 - h * h); return [q * cos(a), h, q * sin(a), .56 + r() * .26]; }); for (let i = 0; i < p.count; i++) { let k = 1; const a = [p.getX(i), p.getY(i), p.getZ(i)]; for (const f of pl) { const d = a[0] * f[0] + a[1] * f[1] + a[2] * f[2]; if (d > f[3]) k = min(k, f[3] / d); } p.setXYZ(i, a[0] * k, a[1] * k * .8, a[2] * k); } geo.computeVertexNormals(); geo.setIndex([...Array(p.count).keys()]); this.instances(geo, this.stone(), list.filter((_, i) => i % 3 === v)); }
  }
  tetrapods(list) { this.instances(tetrapod(), this.stone(), list); }
  // Spray where the swell meets concrete. Each droplet is a function of the
  // time since the crest reached its own block, so it scrubs with everything else.
  spray(points, per = 60, power = 1, life = 2.1, size = 1, alpha = .5) {
    const r = rng(11), P = [], V = [], T = [], X = [];
    for (const [x, z, nx, nz] of points) { const t = this.arrival(x, z); for (let i = 0; i < per; i++) { P.push(x + (r() - .5) * 5, .2 + r() * .8, z + (r() - .5) * 5); const u = (2.2 + 6.4 * r() * r()) * power, k = r() * 2.4; V.push(nx * k + (r() - .5) * 2.4, u, nz * k + (r() - .5) * 2.4); T.push(t + r() * .35, r()); X.push(x); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('aV', new THREE.Float32BufferAttribute(V, 3)); geo.setAttribute('aT', new THREE.Float32BufferAttribute(T, 2));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.u, uPx: this.px ||= { value: 600 }, uL: { value: new THREE.Vector3(life, size, alpha) } }, vertexShader: NOISE + `uniform float uT,uP,uPx;uniform vec3 uL;attribute vec3 aV;attribute vec2 aT;varying float vA;varying vec2 vO;
      void main(){float q=(uT-aT.x)/uP,n=floor(q),s=(q-n)*uP;float m=.75+.6*h1(n*3.7+floor(position.x/9.));vec3 p=position+aV*vec3(1.,m,1.)*s;p.y-=4.9*s*s;vA=(1.-smoothstep(uL.x*.33,uL.x,s))*step(-.6,p.y)*(.35+.6*aT.y);vO=vec2(aT.y*7.,fract(aT.y*91.7));vec4 v=modelViewMatrix*vec4(p,1.);gl_PointSize=clamp(uPx*uL.y*(.05+.2*aT.y*aT.y+s*.34)/-v.z,1.,90.*uL.y);gl_Position=vA<=0.?vec4(2.,2.,2.,1.):projectionMatrix*v;}`,
      fragmentShader: `uniform vec3 uHor,uL;uniform sampler2D uN;varying float vA;varying vec2 vO;void main(){float d=length(gl_PointCoord-.5);float n=uL.y>2.?smoothstep(.35,.75,texture2D(uN,gl_PointCoord*.16+vO).r+.25-d*.6):1.;float a=smoothstep(.5,.0,d)*vA*uL.z*n;gl_FragColor=vec4(uHor*.5+.52,a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    const m = new THREE.Points(geo, mat); m.frustumCulled = false; m.renderOrder = 4; this.scene.add(m); return m;
  }
  // Currents: chevrons riding given streamlines at the stated speed.
  currents(paths) {
    const list = []; const r = rng(5);
    for (const p of paths) { const pts = p.pts.map(a => new THREE.Vector3(a[0], 0, a[1])), c = new THREE.CatmullRomCurve3(pts), L = c.getLength(), n = Math.round(L / (p.gap || 16)); const tab = c.getSpacedPoints(Math.ceil(L / 3)); for (let i = 0; i < n; i++) list.push({ tab, L, v: p.v, o: (i + r() * .4) / n, c: p.c, off: (r() - .5) * (p.w || 6), s: p.s || 1 }); }
    const sh = new THREE.Shape(); sh.moveTo(0, -1.9); sh.lineTo(1.1, .2); sh.lineTo(1.1, 1); sh.lineTo(0, -.8); sh.lineTo(-1.1, 1); sh.lineTo(-1.1, .2); const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-PI / 2); geo.scale(1, 1, -1); geo.index && geo.setIndex([...geo.index.array].reverse()); 
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: .92, depthWrite: false, side: THREE.DoubleSide, fog: false }), list.length); m.frustumCulled = false; m.renderOrder = 5;
    const c = new THREE.Color(); list.forEach((q, i) => m.setColorAt(i, c.set(q.c))); this.scene.add(m);
    const o = new THREE.Object3D();
    m.userData.update = (t, k = 1) => { m.visible = k > .01; if (!m.visible) return; const cd = this.camera.position; list.forEach((q, i) => { const u = ((t * q.v / q.L + q.o) % 1 + 1) % 1, f = u * (q.tab.length - 1.001), a = floor(f), A = q.tab[a], B = q.tab[a + 1], dx = B.x - A.x, dz = B.z - A.z, l = hypot(dx, dz) || 1, x = lerp(A.x, B.x, f - a) - dz / l * q.off, z = lerp(A.z, B.z, f - a) + dx / l * q.off; const d = cd.distanceTo(o.position.set(x, 0, z)), s = q.s * k * smooth(0, .08, u) * smooth(1, .92, u) * clamp(d / 62, .3, 4.5); o.position.y = this.height(x, z) + .25 + d * .004; o.rotation.set(0, Math.atan2(-dx, -dz), 0); o.scale.setScalar(max(.0001, s)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; };
    return m;
  }
  // A line lying on the water, constant width on screen.
  ribbon(color, px = 4, dash = 0, maxN = 260) {
    const geo = new THREE.BufferGeometry(), P = new Float32Array(maxN * 6), U = new Float32Array(maxN * 2), id = []; for (let i = 0; i < maxN - 1; i++) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aU', new THREE.BufferAttribute(U, 1)); geo.setIndex(id);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, d: { value: dash }, o: { value: 1 } }, vertexShader: 'attribute float aU;varying float u;void main(){u=aU;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;uniform float d,o;varying float u;void main(){if(d>0.&&fract(u/d)>.55)discard;gl_FragColor=vec4(c,o);\n#include <colorspace_fragment>\n}' });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 6; this.scene.add(m); const v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Vector3();
    m.set = (pts, op = 1, lift = .3) => {
      m.visible = pts.length > 1 && op > .01; if (!m.visible) return; mat.uniforms.o.value = op; const n = min(maxN, pts.length), cam = this.camera, k = 2 * Math.tan(cam.fov * PI / 360) / this.h; let L = 0;
      for (let i = 0; i < n; i++) { const p = pts[i], a = pts[max(0, i - 1)], b = pts[min(n - 1, i + 1)]; v.set(p[0], p.length > 2 ? p[2] : this.height(p[0], p[1]) + lift, p[1]); w.set(b[0] - a[0], 0, b[1] - a[1]); q.copy(cam.position).sub(v); const d = q.length(); w.cross(q).normalize().multiplyScalar(d * k * px * .5); if (i) L += hypot(p[0] - a[0], p[1] - a[1]); P.set([v.x + w.x, v.y + w.y, v.z + w.z, v.x - w.x, v.y - w.y, v.z - w.z], i * 6); U[i * 2] = U[i * 2 + 1] = L; }
      geo.setDrawRange(0, (n - 1) * 6); geo.attributes.position.needsUpdate = geo.attributes.aU.needsUpdate = true;
    }; m.visible = false; return m;
  }
  // Labels are HTML so they stay sharp and selectable by assistive tech.
  label(id, x, y, z, text, cls = '', style = '', dx = 0, dy = 0) { this.want.push({ id, x, y, z, text, cls, style, dx, dy }); }
  // The swell always runs forward at (close to) real speed, but while the story
  // plays it is eased into step so that a given crest lands on a given moment.
  sync(x, z, storyT) { this.lead = this.arrival(x, z) - storyT; this.wt = this.lead + 200 * this.period; }
  clock(dt, t, S) { const P = this.period; let e = t + this.lead - this.wt; e -= P * Math.round(e / P); this.wt += dt * (1 + (S.playing && S.speed === 1 ? clamp(e * .25, -.25, .25) : 0)); return this.wt; }
  jump(t) { this.wt = t + this.lead + 200 * this.period; }
  // Drop resolution, never smoothness, when the picture gets expensive.
  pace(now = performance.now()) { const d = now - (this.last || now); this.last = now; if (d <= 0 || d > 200) return; this.ms = lerp(this.ms ?? 16, d, .06); if (now - (this.tuned || 0) < 1200) return; const q = this.quality ?? 1, n = this.ms > 21 ? max(.5, q * .85) : this.ms < 17.4 && q < 1 && now - (this.cut || 0) > 9000 ? min(1, q * 1.1) : q; if (n !== q) { if (n < q) this.cut = now; this.quality = n; this.resize(); } this.tuned = now; }
  begin(waveTime, wall) { this.pace(); this.time = waveTime; this.u.uT.value = waveTime; this.u.uWall.value = wall; this.want = []; }
  // subject [x, y, z]: rise just enough to see it over whatever wave is in the way
  view(p, l, fov, roll = 0, subject = null) {
    const c = this.camera; let floorY = this.roof(p[0], p[2]) + .6;
    if (subject) { const [sx, sy, sz] = subject; let need = floorY; for (let i = 0; i < 14; i++) { const u = i / 16, h = u < .8 ? this.roof(lerp(p[0], sx, u), lerp(p[2], sz, u)) + .2 : this.height(lerp(p[0], sx, u), lerp(p[2], sz, u)) + .1; need = max(need, (h - sy * u) / (1 - u)); } floorY = min(need, max(p[1], floorY) + 5); } c.position.set(p[0], max(p[1], floorY), p[2]);
    const a = c.aspect; c.fov = 2 * Math.atan(Math.tan(fov * PI / 360) * (a < 1.45 ? Math.pow(1.45 / a, .8) : 1)) * 180 / PI; c.near = clamp(p[1] * .05, .15, 4); c.updateProjectionMatrix(); if (subject) l = [l[0], l[1] - max(0, c.position.y - p[1] - .4) * .55, l[2]]; c.lookAt(l[0], l[1], l[2]); if (roll) c.rotateZ(roll); c.updateMatrixWorld();
    const fx = l[0] - p[0], fz = l[2] - p[2], pitch = Math.atan2(c.position.y - l[1], hypot(fx, fz)), hv = Math.atan(Math.tan(c.fov * PI / 360) * a), vv = c.fov * PI / 360, steep = pitch + vv > 1.15;
    this.fan.value.set(steep ? PI : min(PI, (hv + (c.position.y < 12 ? .5 : .16)) / max(.35, cos(min(1.3, pitch + vv)))), max(.12, steep ? c.position.y * .06 : max(.02, c.position.y - 3.2) / Math.tan(max(.15, pitch + vv)) * .72), 6500, Math.atan2(-fx, -fz));
    if (this.px) this.px.value = this.h * this.renderer.getPixelRatio() / (2 * Math.tan(c.fov * PI / 360));
  }
  end(focus) {
    const L = this.sunLight; L.target.position.set(focus[0], 0, focus[1]); L.position.copy(L.target.position).addScaledVector(this.sunDir, 160);
    const v = new THREE.Vector3(), seen = new Set(), tags = [];
    for (const q of this.want) {
      v.set(q.x, q.y, q.z).project(this.camera); if (v.z > 1 || abs(v.x) > 1.05 || abs(v.y) > 1.05) continue;
      let e = this.pool.get(q.id); if (!e) { e = document.createElement('div'); this.labelBox.append(e); this.pool.set(q.id, e); }
      const k = 'lb ' + q.cls; if (e.className !== k) e.className = k; if (e.textContent !== q.text) e.textContent = q.text; if (e.dataset.s !== q.style) { e.style.cssText = q.style; e.dataset.s = q.style; }
      e.style.display = ''; const w = e.offsetWidth; const X = clamp((v.x + 1) / 2 * this.w + q.dx, w / 2 + 8, this.w - w / 2 - 8);
      let Y = (1 - v.y) / 2 * this.h + q.dy; if (q.cls === 'tag') { for (let n = 0; n < 6; n++) for (const [a, b, c] of tags) if (abs(a - X) < (c + w) / 2 + 3 && abs(b - Y) < 24) Y = b - 24; tags.push([X, Y, w]); } // name tags stack instead of overlapping
      e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px) translate(-50%,-50%)`; seen.add(q.id);
    }
    for (const [id, e] of this.pool) if (!seen.has(id)) e.style.display = 'none';
    this.renderer.render(this.scene, this.camera);
  }
}

export function tetrapod() {
  const parts = [], dirs = [[0, 1, 0], [.943, -.333, 0], [-.471, -.333, .816], [-.471, -.333, -.816]].map(d => new THREE.Vector3(...d)), up = new THREE.Vector3(0, 1, 0);
  for (const d of dirs) { const c = new THREE.LatheGeometry([[.47, 0], [.4, .42], [.31, 1.02], [.285, 1.13], [.24, 1.18], [0, 1.2]].map(p => new THREE.Vector2(...p)), 14); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); parts.push(c); }
  return merge(parts);
}
export function merge(list, uv) {
  const P = [], N = [], I = [], U = []; let o = 0;
  for (const g0 of list) { P.push(...g0.attributes.position.array); N.push(...g0.attributes.normal.array); if (uv) U.push(...g0.attributes.uv.array); I.push(...[...g0.index.array].map(i => i + o)); o += g0.attributes.position.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); m.setIndex(I); if (uv) m.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return m;
}

/* ---------- people ---------- */
export function boardGeometry(len = 2.35, wid = .56) {
  const s = new THREE.Shape(), h = len / 2, w = wid / 2; s.moveTo(0, h); s.bezierCurveTo(w * .75, h * .82, w * 1.05, h * .3, w, -.05); s.bezierCurveTo(w * .95, -h * .6, w * .7, -h * .92, w * .42, -h); s.lineTo(-w * .42, -h); s.bezierCurveTo(-w * .7, -h * .92, -w * .95, -h * .6, -w, -.05); s.bezierCurveTo(-w * 1.05, h * .3, -w * .75, h * .82, 0, h);
  const e = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 14 }); e.rotateX(-PI / 2); const p = e.attributes.position; for (let i = 0; i < p.count; i++) { const f = max(0, (-p.getZ(i) / h - .35)); p.setY(i, p.getY(i) + f * f * .42); } e.computeVertexNormals(); return e;
}
// Joints in board space: nose toward -Z. Mirrored limbs are [left, right].
const POSE = {
  prone: (a) => { const h = s => { const q = a + (s > 0 ? PI : 0); return [s * .44, .14 + .3 * max(-.4, sin(q)), -.52 + .5 * cos(q)]; }; return { hip: [0, .22, .38], neck: [0, .38, -.2], head: [0, .56, -.4], hand: [h(-1), h(1)], elb: [[-.42, .36, -.3], [.42, .36, -.3]], knee: [[-.11, .19, .82], [.11, .19, .82]], foot: [[-.12, .24, 1.24], [.12, .24, 1.24]] }; },
  sit: (a) => ({ hip: [0, .22, .28], neck: [0, .76, .22], head: [0, 1, .17], hand: [[-.24, .26, -.12], [.24, .26, -.12]], elb: [[-.31, .46, .14], [.31, .46, .14]], knee: [[-.34, .1, -.1], [.34, .1, -.1]], foot: [[-.34, -.42, -.05], [.34, -.42, -.05]] }),
  point: (a) => ({ hip: [0, .22, .28], neck: [0, .78, .22], head: [0, 1.02, .17], hand: [[-.24, .26, -.12], [.5, 1.36 + .14 * sin(a * 2), -.32]], elb: [[-.31, .46, .14], [.4, 1, -.05]], knee: [[-.34, .1, -.1], [.34, .1, -.1]], foot: [[-.34, -.42, -.05], [.34, -.42, -.05]] }),
  help: (a) => ({ hip: [.52, -.5, .3], neck: [.46, .04, .08], head: [.45, .29, .02], hand: [[.1, .14, -.06], [.72, .74 + .16 * sin(a * 1.7), -.1]], elb: [[.24, .1, .1], [.72, .34, 0]], knee: [[.4, -.9, .5], [.66, -.9, .45]], foot: [[.4, -1.3, .7], [.66, -1.3, .7]] }),
  hang: (a) => ({ hip: [.55, -.42, .3], neck: [.4, .12, .04], head: [.36, .35, -.02], hand: [[-.12, .16, -.18], [.04, .16, .16]], elb: [[.14, .22, -.14], [.26, .2, .2]], knee: [[.5, -.85, .5], [.74, -.85, .45]], foot: [[.5, -1.25, .75], [.74, -1.25, .75]] }),
  hangL: (a) => { const p = POSE.hang(a), m = q => [-q[0], q[1], q[2]]; return { hip: m(p.hip), neck: m(p.neck), head: m(p.head), hand: p.hand.map(m).reverse(), elb: p.elb.map(m).reverse(), knee: p.knee.map(m).reverse(), foot: p.foot.map(m).reverse() }; },
  lieBack: (a) => ({ hip: [0, .24, .78], neck: [0, .32, .24], head: [0, .5, .08], hand: [[-.27, .1, .06], [.27, .1, .06]], elb: [[-.34, .24, .26], [.34, .24, .26]], knee: [[-.12, .12, 1.2], [.12, .12, 1.2]], foot: [[-.14, -.06, 1.6], [.14, -.06, 1.6]] }),
  lieFront: (a) => ({ hip: [0, .26, .1], neck: [0, .34, -.44], head: [0, .52, -.6], hand: [[-.27, .1, -.62], [.27, .1, -.62]], elb: [[-.34, .26, -.42], [.34, .26, -.42]], knee: [[-.16, .16, .5], [.16, .16, .5]], foot: [[-.24, .05, .84], [.24, .05, .84]] }),
  push: (a) => ({ hip: [0, -.1, 1.95], neck: [0, .1, 1.42], head: [0, .33, 1.28], hand: [[-.2, .12, 1.02], [.2, .12, 1.02]], elb: [[-.3, .05, 1.2], [.3, .05, 1.2]], knee: [[-.14, -.2 + .14 * sin(a * 3), 2.35], [.14, -.2 - .14 * sin(a * 3), 2.35]], foot: [[-.14, -.15 + .24 * sin(a * 3), 2.75], [.14, -.15 - .24 * sin(a * 3), 2.75]] }),
  stand: (a) => ({ hip: [0, .92, 0], neck: [0, 1.45, 0], head: [0, 1.7, -.02], hand: [[-.3, .84, -.04], [.3, .84, -.04]], elb: [[-.3, 1.14, .04], [.3, 1.14, .04]], knee: [[-.12, .48, -.03], [.12, .48, -.03]], foot: [[-.13, .02, 0], [.13, .02, 0]] }),
  wade: (a) => ({ hip: [0, .55, 0], neck: [0, 1.05, -.12], head: [0, 1.28, -.2], hand: [[-.42, .7, -.3], [.42, .7, -.3]], elb: [[-.4, .8, -.05], [.4, .8, -.05]], knee: [[-.14, .1, -.05 + .12 * sin(a)], [.14, .1, -.05 - .12 * sin(a)]], foot: [[-.14, -.35, .1 * sin(a)], [.14, -.35, -.1 * sin(a)]] }),
  wedged: (a) => ({ hip: [0, -.1, .1], neck: [.06, .42 + .03 * sin(a * 2), -.02], head: [.12, .66 + .03 * sin(a * 2), -.12], hand: [[-.5, .62, -.3], [.52, .78, -.12]], elb: [[-.4, .32, -.1], [.46, .42, .02]], knee: [[-.14, -.4, -.2], [.16, -.42, -.15]], foot: [[-.1, -.8, 0], [.12, -.8, .05]] }),
  brace: (a) => ({ hip: [0, .56, .22], neck: [0, .92, -.16], head: [0, 1.1, -.34], hand: [[-.24, .3, -.62], [.24, .3, -.62]], elb: [[-.32, .56, -.38], [.32, .56, -.38]], knee: [[-.28, .4, -.14], [.3, .34, .1]], foot: [[-.3, 0, .1], [.34, 0, .42]] })
};
let boardG, bodyG, crowdG;
/* ---- the body: one smooth skin around the joints, meshed once, then moved by bones
   joints: 0 hip 1 neck 2 head | L 3 shoulder 4 elbow 5 hand 6 hip 7 knee 8 foot | R 9..14 | 15 face direction */
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function joints(P, J = Array.from({ length: 16 }, () => V3())) {
  const { hip, neck, head } = P, up = clamp((neck[1] - hip[1]) / .45); J[0].set(...hip); J[1].set(...neck); J[2].set(...head);
  for (const i of [0, 1]) { const o = 3 + i * 6, sd = i ? 1 : -1; J[o].set(neck[0] + sd * .185, neck[1] - .06 * (neck[1] - hip[1] > .3 ? 1 : .4), neck[2]); J[o + 1].set(...P.elb[i]); J[o + 2].set(...P.hand[i]); J[o + 3].set(hip[0] + sd * .095, hip[1] - .02, hip[2]); J[o + 4].set(...P.knee[i]); J[o + 5].set(...P.foot[i]); }
  J[15].set(0, lerp(.15, -.12, up), -1).normalize(); return J;
}
const sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const cone = (x, y, z, a, b, r1, r2) => { const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return hypot(px - bx * h, py - by * h, pz - bz * h) - (r1 + (r2 - r1) * h); };
const ell = (x, y, z, a, b, c) => { const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 ? k0 * (k0 - 1) / k1 : -min(a, b, c); };
// returns f(x,y,z) => distance; f.m holds what the nearest surface is: 0 suit, 1 top, 2 skin, 3 hair
function bodyField(J) {
  const up = J[1].clone().sub(J[0]).normalize(), sd = V3(1, 0, 0), fw = sd.clone().cross(up).normalize(); const mix = (a, b, t) => a.clone().lerp(b, t), add = (a, d, t) => a.clone().addScaledVector(d, t);
  const c = mix(J[0], J[1], .72), c2 = mix(J[0], J[1], .36), pl = add(J[0], up, .02), n0 = add(J[1], up, -.02), n1 = add(J[2], up, -.02);
  const L = [0, 1].map(i => { const o = 3 + i * 6, [sh, e, h, hj, k, f] = J.slice(o, o + 6), fd = h.clone().sub(e).normalize(), td = f.clone().sub(k).normalize(), ft = J[15].clone().multiplyScalar(.9).addScaledVector(td, .35).normalize();
    return { sh, e, h, hj, k, f, u1: mix(e, h, .12), u2: mix(e, h, .4), h1: add(h, fd, .02), h2: add(h, fd, .1), h3: add(h, fd, .09), h4: add(h, fd, .17), c1: mix(k, f, .1), c2: mix(k, f, .45), f1: add(add(f, td, .03), ft, -.03), f2: add(add(f, td, .035), ft, .15) }; });
  const hu = J[2].clone().sub(J[1]).normalize(); hu.addScaledVector(J[15], -hu.dot(J[15]) * .7).normalize(); const hs = hu.clone().cross(J[15]).normalize().negate(), hf = hs.clone().cross(hu).normalize(); if (hf.dot(J[15]) < 0) hf.negate();
  const E = (o, x, y, z, a, b, q) => { const X = x - o.x, Y = y - o.y, Z = z - o.z; return ell(X * sd.x + Y * sd.y + Z * sd.z, X * up.x + Y * up.y + Z * up.z, X * fw.x + Y * fw.y + Z * fw.z, a, b, q); };
  const f = (x, y, z) => {
    const t = sm(E(c, x, y, z, .185, .2, .125), E(c2, x, y, z, .142, .17, .1), .12), pel = E(pl, x, y, z, .17, .135, .125); let legs = 9, arms = 9, hands = 9, feet = 9;
    for (const q of L) {
      let a = sm(hypot(x - q.sh.x, y - q.sh.y, z - q.sh.z) - .072, cone(x, y, z, q.sh, q.e, .058, .045), .05); a = sm(a, cone(x, y, z, q.u1, q.u2, .047, .044), .04); arms = min(arms, sm(a, cone(x, y, z, q.e, q.h, .043, .029), .04));
      hands = min(hands, sm(cone(x, y, z, q.h1, q.h2, .036, .026), cone(x, y, z, q.h3, q.h4, .023, .014), .03));
      let g = sm(cone(x, y, z, q.hj, q.k, .092, .058), cone(x, y, z, q.c1, q.c2, .055, .056), .05); legs = min(legs, sm(g, cone(x, y, z, q.k, q.f, .05, .035), .05)); feet = min(feet, sm(hypot(x - q.f.x, y - q.f.y, z - q.f.z) - .04, cone(x, y, z, q.f1, q.f2, .036, .024), .05));
    }
    const neck = cone(x, y, z, n0, n1, .058, .05), X = x - J[2].x, Y = y - J[2].y, Z = z - J[2].z, hx = abs(X * hs.x + Y * hs.y + Z * hs.z), hy = X * hu.x + Y * hu.y + Z * hu.z, hz = X * hf.x + Y * hf.y + Z * hf.z;
    let head = ell(hx, hy - .02, hz + .005, .077, .105, .095); head = sm(head, ell(hx, hy + .055, hz - .032, .055, .06, .06), .05); head = sm(head, ell(hx, hy + .006, hz - .1, .014, .026, .022), .02); head = sm(head, ell(hx - .079, hy + .005, hz + .008, .014, .03, .02), .012);
    const hair = max(ell(hx, hy - .034, hz + .016, .089, .108, .103), -(hy - .05 + max(-hz, -.03) * 1.5) * .75);
    const d = sm(sm(t, arms, .075), neck, .05), lo = sm(pel, legs, .06); let all = sm(d, lo, .1); all = sm(sm(sm(all, hands, .02), feet, .03), head, .03);
    f.m = lo < d ? 0 : 1; if (min(hands, feet) < min(d, lo) - .002 || min(head, neck + .012) < d - .001) f.m = 2; if (hair < all) f.m = 3; return min(all, hair);
  };
  return f;
}
// Surface nets, evaluated only near the skin.
function skinMesh(J, cell) {
  const f = bodyField(J), lo = J[0].clone(), hi = J[0].clone(); for (let i = 0; i < 15; i++) { lo.min(J[i]); hi.max(J[i]); } lo.addScalar(-.24); hi.addScalar(.24);
  const n = ['x', 'y', 'z'].map(a => Math.ceil((hi[a] - lo[a]) / cell) + 1), B = 5, D = new Float32Array(n[0] * n[1] * n[2]).fill(1), at = (i, j, k) => (k * n[1] + j) * n[0] + i;
  for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) { const h = cell * B / 2, d = f(lo.x + i * cell + h, lo.y + j * cell + h, lo.z + k * cell + h); if (abs(d) < cell * B * 1.25 + .02) for (let c = k; c < min(k + B, n[2]); c++) for (let b = j; b < min(j + B, n[1]); b++) for (let a = i; a < min(i + B, n[0]); a++) D[at(a, b, c)] = f(lo.x + a * cell, lo.y + b * cell, lo.z + c * cell); else if (d < 0) for (let c = k; c < min(k + B, n[2]); c++) for (let b = j; b < min(j + B, n[1]); b++) for (let a = i; a < min(i + B, n[0]); a++) D[at(a, b, c)] = -1; }
  const id = new Int32Array(D.length).fill(-1), P = [], N = [], M = [], I = [], cs = [0, 1, 2, 3, 4, 5, 6, 7].map(q => [q & 1, q >> 1 & 1, q >> 2]), ed = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) ed.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = cs.map(c => D[at(i + c[0], j + c[1], k + c[2])]); let m = 0; for (const q of v) if (q < 0) m++; if (!m || m === 8) continue; let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of ed) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += lerp(cs[a][0], cs[b][0], t); y += lerp(cs[a][1], cs[b][1], t); z += lerp(cs[a][2], cs[b][2], t); c++; }
    x = lo.x + (i + x / c) * cell; y = lo.y + (j + y / c) * cell; z = lo.z + (k + z / c) * cell; const e = cell * .5; let nx, ny, nz;
    for (let q = 0; q < 2; q++) { const d = f(x, y, z); nx = f(x + e, y, z) - f(x - e, y, z); ny = f(x, y + e, z) - f(x, y - e, z); nz = f(x, y, z + e) - f(x, y, z - e); const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (!q) { const s = clamp(d, -cell, cell) * .9; x -= nx * s; y -= ny * s; z -= nz * s; } }
    f(x, y, z); id[at(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(nx, ny, nz); M.push(f.m);
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const a = D[at(i, j, k)] < 0; for (let ax = 0; ax < 3; ax++) { const o = [0, 0, 0]; o[ax] = 1; const b = D[at(i + o[0], j + o[1], k + o[2])] < 0; if (a === b) continue; const u = [0, 0, 0], w = [0, 0, 0]; u[(ax + 1) % 3] = 1; w[(ax + 2) % 3] = 1; const g = (s, t) => id[at(i - u[0] * s - w[0] * t, j - u[1] * s - w[1] * t, k - u[2] * s - w[2] * t)], q = [g(0, 0), g(1, 0), g(1, 1), g(0, 1)]; if (min(...q) < 0) continue; a ? I.push(q[0], q[1], q[2], q[0], q[2], q[3]) : I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.userData.m = M; return g;
}
const paintBody = (g, cols) => { const c = new THREE.Color(), C = []; for (const m of g.userData.m) { c.set(cols[m]); C.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g; };
const REST = { hip: [0, .95, 0], neck: [0, 1.42, 0], head: [0, 1.6, -.02], elb: [[-.42, 1.2, .02], [.42, 1.2, .02]], hand: [[-.6, .98, -.02], [.6, .98, -.02]], knee: [[-.17, .52, -.02], [.17, .52, -.02]], foot: [[-.24, .1, .02], [.24, .1, .02]] };
// bones: 0 torso, 1 head, then per side upper arm, forearm, thigh, shin
const BONES = [[0, 1], [1, 2], [3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [12, 13], [13, 14]];
let restJ, restF;
function frames(J) {
  const Q = [], up = J[1].clone().sub(J[0]).normalize(), x = V3(1, 0, 0), z = x.clone().cross(up).normalize(); Q[0] = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(z).normalize(), up, z));
  const f = J[15], hu = J[2].clone().sub(J[1]).normalize(); hu.addScaledVector(f, -hu.dot(f) * .7).normalize(); const zz = f.clone().negate(); zz.addScaledVector(hu, -zz.dot(hu)).normalize(); Q[1] = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(hu.clone().cross(zz).normalize(), hu, zz)); return Q;
}
function bodyGeometry() {
  restJ = joints(REST); restF = frames(restJ); const g = skinMesh(restJ, .0125), p = g.attributes.position, si = [], sw = [], v = V3(), a = V3(), b = V3(), rad = [.13, .08, .05, .038, .08, .045, .05, .038, .08, .045];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const w = BONES.map(([s, e], n) => { a.copy(restJ[s]); b.copy(restJ[e]); if (n === 1) { a.lerp(b, .35); b.y += .1; } const d = b.clone().sub(a), h = clamp(v.clone().sub(a).dot(d) / d.lengthSq()); const q = a.addScaledVector(d, h).distanceTo(v) - rad[n]; return [Math.pow(max(0, 1 - max(0, q) / .075), 2) + 1e-6 / (1 + q * q * 400), n]; }).sort((x, y) => y[0] - x[0]).slice(0, 4), t = w.reduce((q, r) => q + r[0], 0); for (const [q, n] of w) { si.push(n); sw.push(q / t); } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g;
}
export class Surfer {
  constructor(world, { suit = '#1b2226', trim = '#1b2226', board = '#f3efe2', skin = '#c98f6c', hair = '#15110e' }) {
    boardG ||= boardGeometry(); bodyG ||= bodyGeometry(); this.w = world; this.g = new THREE.Group(); this.board = new THREE.Group();
    const bm = new THREE.Mesh(boardG, new THREE.MeshStandardMaterial({ color: board, roughness: .28 })); bm.castShadow = true; const str = new THREE.Mesh(new THREE.BoxGeometry(.012, .004, 1.7), new THREE.MeshStandardMaterial({ color: '#7a5a3c' })); str.position.set(0, .073, .22); this.board.add(bm, str);
    for (const [x, z] of [[0, 1], [-.15, .84], [.15, .84]]) { const f = new THREE.Mesh(new THREE.ConeGeometry(.055, .13, 3), new THREE.MeshStandardMaterial({ color: '#22282b' })); f.scale.x = .18; f.position.set(x, -.08, z); f.rotation.x = PI; this.board.add(f); }
    this.J = joints(REST); const geo = bodyG.clone(); geo.userData = bodyG.userData; paintBody(geo, [suit, trim, skin, hair]);
    this.skin = new THREE.SkinnedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .52 })); this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.skin.add(b); return b; });
    this.skin.bind(new THREE.Skeleton(this.bones, BONES.map(() => new THREE.Matrix4())), new THREE.Matrix4()); this.skin.frustumCulled = false; this.skin.castShadow = this.skin.receiveShadow = true; this.g.add(this.board, this.skin); world.scene.add(this.g); (world.people ||= []).push(this);
  }
  // pose may be 'a' or ['a','b',u] to blend
  set({ x, z, y = null, yaw = 0, pose = 'prone', phase = 0, scale = 1, board = true, ride = 1, pitch = 0, roll = 0, visible = true }) {
    this.g.visible = visible; if (!visible) return; const W = this.w;
    let P; if (Array.isArray(pose)) { const A = POSE[pose[0]](phase), B = POSE[pose[1]](phase), u = pose[2], mx = (p, q) => p.map((v, i) => lerp(v, q[i], u)); P = {}; for (const k in A) P[k] = Array.isArray(A[k][0]) ? A[k].map((p, i) => mx(p, B[k][i])) : mx(A[k], B[k]); } else P = POSE[pose](phase);
    const e = 1.1, hy = y ?? W.height(x, z), fx = -sin(yaw), fz = -cos(yaw);
    let pi = pitch, ro = roll; if (y === null && ride) { pi += Math.atan2(W.height(x + fx * e, z + fz * e) - W.height(x - fx * e, z - fz * e), 2 * e) * .85 * ride; ro += Math.atan2(W.height(x - fz * .6, z + fx * .6) - W.height(x + fz * .6, z - fx * .6), 1.2) * -.6 * ride; }
    this.g.position.set(x, hy + .03, z); this.g.rotation.set(pi, yaw, ro, 'YXZ'); this.g.scale.setScalar(scale); this.board.visible = board;
    const J = joints(P, this.J), F = frames(J), Q = []; const T = V3(), d0 = V3(), d1 = V3(), M = new THREE.Matrix4();
    BONES.forEach(([s, e], n) => {
      let q; if (n < 2) q = F[n].clone().multiply(restF[n].clone().invert());
      else { const par = (n - 2) % 4 === 1 || (n - 2) % 4 === 3 ? Q[n - 1] : Q[0]; d0.subVectors(restJ[e], restJ[s]).normalize().applyQuaternion(par); d1.subVectors(J[e], J[s]).normalize(); q = new THREE.Quaternion().setFromUnitVectors(d0, d1).multiply(par); }
      Q[n] = q; const o = n === 1 ? e : s, len = clamp(J[s].distanceTo(J[e]) / restJ[s].distanceTo(restJ[e]), .75, 1.35), ax = d0.subVectors(restJ[e], restJ[s]).normalize(), k = n === 1 ? 0 : len - 1, m = this.bones[n].matrix;
      // stretch along the bone, turn it, then carry it to the posed joint
      M.set(1 + k * ax.x * ax.x, k * ax.x * ax.y, k * ax.x * ax.z, 0, k * ax.y * ax.x, 1 + k * ax.y * ax.y, k * ax.y * ax.z, 0, k * ax.z * ax.x, k * ax.z * ax.y, 1 + k * ax.z * ax.z, 0, 0, 0, 0, 1);
      m.makeRotationFromQuaternion(q).multiply(M); T.copy(restJ[o]).applyMatrix4(m); m.setPosition(J[o].x - T.x, J[o].y - T.y, J[o].z - T.z); this.bones[n].matrixWorldNeedsUpdate = true;
    });
  }
}
// One merged low-detail surfer for crowds.
export function crowd(world, n, suit = '#20282c') {
  crowdG ||= paintBody(skinMesh(joints(POSE.sit(0)), .036), [suit, suit, '#c98f6c', '#15110e']);
  const bodies = new THREE.InstancedMesh(crowdG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), n); boardG ||= boardGeometry(); const boards = new THREE.InstancedMesh(boardG, new THREE.MeshStandardMaterial({ roughness: .4 }), n), c = new THREE.Color(), cols = ['#f3efe2', '#e8d9a8', '#cfe0e2', '#f0c7b0', '#ffffff'];
  for (let i = 0; i < n; i++) boards.setColorAt(i, c.set(cols[i % 5])); bodies.frustumCulled = boards.frustumCulled = false; world.scene.add(bodies, boards); const o = new THREE.Object3D();
  return { place(i, x, z, yaw, s) { o.position.set(x, world.height(x, z) + .03, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(s); o.updateMatrix(); bodies.setMatrixAt(i, o.matrix); boards.setMatrixAt(i, o.matrix); }, done() { bodies.instanceMatrix.needsUpdate = boards.instanceMatrix.needsUpdate = true; }, show(v) { bodies.visible = boards.visible = v; } };
}

/* ---------- time helpers ---------- */
// keys: [t, ...values]; eased between neighbours.
export function track(keys, ease = true) { return t => { if (t <= keys[0][0]) return keys[0].slice(1); for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) { const a = keys[i - 1], b = keys[i]; let u = (t - a[0]) / max(.001, b[0] - a[0]); if (ease) u = u * u * (3 - 2 * u); return a.slice(1).map((v, k) => lerp(v, b[k + 1], u)); } return keys.at(-1).slice(1); }; }
// shots: [{t, a:[px,py,pz,lx,ly,lz,fov], b:[...], on:fn}] - each holds until the next, drifting a -> b.
export function camera(shots, end) { return t => { let i = shots.length - 1; while (i > 0 && t < shots[i].t) i--; const s = shots[i], e = i < shots.length - 1 ? shots[i + 1].t : end; let u = clamp((t - s.t) / (e - s.t)); u = s.linear ? u : u * u * (3 - 2 * u); const v = s.a.map((q, k) => lerp(q, (s.b || s.a)[k], u)); if (s.on) { const o = s.on(t); v[0] += o[0]; v[2] += o[1]; v[3] += o[0]; v[5] += o[1]; } return { p: v.slice(0, 3), l: v.slice(3, 6), f: v[6], i, u }; }; }
export const range = (a, b, s) => { const r = []; for (let v = a; v < b - 1e-6; v += s) r.push(v); r.push(b); return r; };
