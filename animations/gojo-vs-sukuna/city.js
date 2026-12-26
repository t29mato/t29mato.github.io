// Night city set for the 3D duel: a scramble crossing, its buildings, sky, rain,
// planar wet reflections, and the two set-piece destructions (the slash, the bore).
// Every visual is a pure function of the values handed to update(); randomness is seeded.
import * as THREE from '../lib/three.module.min.js';

const { sin, cos, PI, min, max, abs, floor, sqrt, round, hypot, atan2, pow, exp } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const NL = 16, NC = 14;                          // spill lights, buildings the slash can cut
const mulberry = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ------------------------------------------------------------------ noise */
// Tiling RGBA noise: R soft fbm, G independent fbm, B fine grain, A cells (distance to feature points).
function noiseTexture() {
  const N = 512, data = new Uint8Array(N * N * 4), rnd = mulberry(77);
  const layer = (cells, amp, buf) => {
    const g = new Float32Array(cells * cells).map(() => rnd()), s = cells / N;
    const ix = new Int32Array(N), ix1 = new Int32Array(N), fx = new Float32Array(N);
    for (let i = 0; i < N; i++) { const v = i * s, k = floor(v), f = v - k; ix[i] = k % cells; ix1[i] = (k + 1) % cells; fx[i] = f * f * f * (f * (f * 6 - 15) + 10); }
    for (let y = 0; y < N; y++) { const r0 = ix[y] * cells, r1 = ix1[y] * cells, v = fx[y]; for (let x = 0; x < N; x++) { const u = fx[x], a = g[r0 + ix[x]], b = g[r0 + ix1[x]], c = g[r1 + ix[x]], d = g[r1 + ix1[x]]; buf[y * N + x] += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v); } }
  };
  const fbm = (base, oct) => { const b = new Float32Array(N * N); let a = .5, s = 0; for (let i = 0; i < oct; i++) { layer(base << i, a, b); s += a; a *= .52; } let lo = 9, hi = -9; for (const v of b) { lo = min(lo, v); hi = max(hi, v); } return b.map(v => (v - lo) / (hi - lo)); };
  const r = fbm(4, 6), g = fbm(6, 5), b = fbm(64, 3), a = new Float32Array(N * N).fill(9), C = 16;
  const pts = []; for (let i = 0; i < C * C; i++) pts.push(rnd(), rnd());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const gx = x / N * C, gy = y / N * C, cx = floor(gx), cy = floor(gy); let m = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((cy + j + C) % C) * C + (cx + i + C) % C, dx = cx + i + pts[k * 2] - gx, dy = cy + j + pts[k * 2 + 1] - gy; m = min(m, dx * dx + dy * dy); } a[y * N + x] = min(1, sqrt(m)); }
  for (let i = 0; i < N * N; i++) { data[i * 4] = r[i] * 255; data[i * 4 + 1] = g[i] * 255; data[i * 4 + 2] = b[i] * 255; data[i * 4 + 3] = a[i] * 255; }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ------------------------------------------------------------- sign atlas */
// 2048 x 2048: two rows of 1:4 blade signs, 4:1 fascias, squares, 2:1 billboards. k = emissive strength.
const JP = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP","Noto Sans CJK JP",Meiryo,sans-serif', MIN = '"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif', LAT = '"Futura","Avenir Next","Helvetica Neue",Arial,sans-serif';
function signAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 2048; const g = c.getContext('2d'), rnd = mulberry(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048); g.textAlign = 'center'; g.textBaseline = 'middle';
  const A = { V: [], H: [], Q: [], B: [], vend: null }, reg = (l, x, y, w, h, k) => l.push({ u0: (x + 2) / 2048, v0: 1 - (y + h - 2) / 2048, u1: (x + w - 2) / 2048, v1: 1 - (y + 2) / 2048, k });
  const neon = (s, x, y, col, font, w = 5) => { g.font = font; g.lineJoin = 'round'; g.shadowColor = col; g.shadowBlur = 26; g.strokeStyle = col; g.lineWidth = w + 5; g.strokeText(s, x, y); g.shadowBlur = 8; g.fillStyle = '#fff'; g.fillText(s, x, y); g.shadowBlur = 0; g.globalAlpha = .55; g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = 1; };
  const flat = (s, x, y, col, font) => { g.font = font; g.fillStyle = col; g.fillText(s, x, y); };
  const grad = (x, y, w, h, a, b) => { const q = g.createLinearGradient(x, y, x, y + h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(x, y, w, h); };
  // blade signs: [text, mode, colour a, colour b]
  const vs = [['カラオケ', 0, '#ff2e63', '#fff'], ['居酒屋', 1, '#ffb52e', '#2a0b00'], ['喫茶', 0, '#39e6ff', '#fff'], ['ラーメン', 1, '#e9202a', '#fff6d8'], ['麻雀', 0, '#6dff8b', '#fff'], ['薬', 1, '#f4fbff', '#0b8a4a'], ['焼肉', 1, '#14060a', '#ff5030'], ['映画館', 0, '#c06bff', '#fff'], ['眼鏡', 1, '#1b4fff', '#ffffff'], ['酒場', 0, '#ff8a2e', '#fff'], ['占い', 1, '#5b1fa8', '#ffd9ff'], ['美容室', 1, '#ffe3f0', '#d0186c'], ['漫画', 0, '#ffe14a', '#fff'], ['貸会議室', 1, '#dff4ff', '#123a7a'], ['純喫茶', 1, '#3a160a', '#ffd48a'], ['HOTEL', 0, '#ff4fd0', '#fff'],
    ['古着', 1, '#ff5d1f', '#fff'], ['レコード', 0, '#38b6ff', '#fff'], ['歯科', 1, '#ffffff', '#1277c9'], ['遊技場', 0, '#ffd21f', '#fff'], ['書店', 1, '#0d5c4a', '#eafff4'], ['焼鳥', 1, '#c81414', '#ffe9b0'], ['24H', 0, '#4dffea', '#fff'], ['英会話', 1, '#ffd400', '#1a1a5a'], ['銭湯', 0, '#5aa2ff', '#fff'], ['質', 1, '#d61a1a', '#fff'], ['LIVE', 0, '#ff3b3b', '#fff'], ['寿司', 1, '#f7f1df', '#b01010'], ['珈琲', 0, '#ffb060', '#fff'], ['整体', 1, '#12a07a', '#fff'], ['餃子', 1, '#ff3a10', '#fff2a8'], ['BAR', 0, '#b87bff', '#fff']];
  vs.forEach(([s, m, a, b], i) => { const x = i % 16 * 128, y = floor(i / 16) * 512; if (m) { grad(x, y, 128, 512, a, a); g.globalAlpha = .18; grad(x, y, 128, 512, '#fff', '#000'); g.globalAlpha = 1; g.strokeStyle = b; g.lineWidth = 3; g.strokeRect(x + 9, y + 9, 110, 494); } else { grad(x, y, 128, 512, '#0a0714', '#150a24'); g.strokeStyle = a; g.shadowColor = a; g.shadowBlur = 16; g.lineWidth = 5; g.strokeRect(x + 12, y + 12, 104, 488); g.shadowBlur = 0; }
    const ch = [...s], sz = min(92, 440 / ch.length * .92), step = min(118, 450 / ch.length), y0 = y + 256 - step * (ch.length - 1) / 2, f = `900 ${sz}px ${i % 3 == 1 ? MIN : JP}`; ch.forEach((q, j) => { const py = y0 + j * step; if (q === 'ー') { g.save(); g.translate(x + 64, py); g.rotate(PI / 2); m ? flat(q, 0, 0, b, f) : neon(q, 0, 0, a, f); g.restore(); } else m ? flat(q, x + 64, py, b, f) : neon(q, x + 64, py, a, f); }); reg(A.V, x, y, 128, 512, m ? .85 : 1.9); });
  const hs = [['カラオケ 24H', 1, '#e8175d', '#fff'], ['純喫茶 ツキミ', 1, '#2b1008', '#ffcf86'], ['くすり', 1, '#f2fff8', '#0a9a50'], ['MOKURA', 0, '#36e0ff', '#fff'], ['大衆酒場 よふけ', 1, '#a80f0f', '#ffefc0'], ['HOSHIKO', 1, '#101430', '#a8c8ff'], ['古書 と レコード', 1, '#123c34', '#f6e9c6'], ['OPEN 24H', 0, '#ff9d2e', '#fff'], ['ドーナツ', 1, '#ffd3e6', '#c01868'], ['TONARI', 1, '#ffffff', '#111'], ['ゲーム', 0, '#ff48c8', '#fff'], ['焼鳥 炭火', 1, '#1a0906', '#ff7a38'], ['めがね', 1, '#1048d8', '#fff'], ['YOFUKE', 0, '#9a6bff', '#fff'], ['花', 1, '#fff2f6', '#2c8a3c'], ['無料案内所', 1, '#ffd500', '#c00020']];
  hs.forEach(([s, m, a, b], i) => { const x = i % 4 * 512, y = 1024 + floor(i / 4) * 128, f = `900 ${min(84, 430 / [...s].length * 1.25)}px ${/^[A-Z0-9 ]+$/.test(s) ? LAT : i % 2 ? JP : MIN}`; grad(x, y, 512, 128, m ? a : '#0b0716', m ? a : '#170a22'); if (m) { g.globalAlpha = .22; grad(x, y, 512, 128, '#fff', '#000'); g.globalAlpha = 1; flat(s, x + 256, y + 68, b, f); g.fillStyle = b; g.fillRect(x + 14, y + 112, 484, 4); } else { g.strokeStyle = a; g.shadowColor = a; g.shadowBlur = 14; g.lineWidth = 4; g.strokeRect(x + 10, y + 10, 492, 108); g.shadowBlur = 0; neon(s, x + 256, y + 67, a, f); } reg(A.H, x, y, 512, 128, m ? .85 : 2); });
  const qs = [['3F', '占', '#6a22c8', '#fff'], ['B1', '酒', '#111', '#ffb040'], ['5F', '歯', '#eef8ff', '#1370c0'], ['2F', '麺', '#d01818', '#fff0c0'], ['4F', '髪', '#ffd0e4', '#a01050'], ['6F', '麻', '#0c5a38', '#dfffe0'], ['7F', '薬', '#fdfdfd', '#18a050'], ['1F', '珈', '#2a120a', '#ffc070']];
  qs.forEach(([a, b, c0, c1], i) => { const x = i * 256, y = 1536; grad(x, y, 256, 256, c0, c0); g.globalAlpha = .2; grad(x, y, 256, 256, '#fff', '#000'); g.globalAlpha = 1; flat(b, x + 98, y + 136, c1, `900 150px ${JP}`); flat(a, x + 206, y + 206, c1, `800 58px ${LAT}`); reg(A.Q, x, y, 256, 256, .85); });
  // billboards: abstract graphics
  const bx = i => i * 512; let y = 1792;
  grad(0, y, 512, 256, '#ff5a3c', '#7a1fd0'); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(150, y + 150, 86, 0, TAU); g.fill(); g.fillStyle = '#2a0a4a'; for (let i = 0; i < 9; i++) g.fillRect(40, y + 150 + i * 12, 220, 3 + i * .9); flat('ヨルノマチ', 370, y + 110, '#fff', `900 50px ${JP}`); flat('ALL NIGHT', 370, y + 170, '#ffe9a0', `800 34px ${LAT}`); reg(A.B, 0, y, 512, 256, .8);
  grad(512, y, 512, 256, '#06283a', '#0ab0b8'); g.strokeStyle = '#d8fffb'; g.lineWidth = 9; for (let i = 0; i < 7; i++) { g.globalAlpha = 1 - i * .12; g.beginPath(); g.arc(640, y + 128, 16 + i * 17, 0, TAU); g.stroke(); } g.globalAlpha = 1; flat('深呼吸', 880, y + 112, '#fff', `900 74px ${MIN}`); flat('SHIN - KOKYU', 880, y + 182, '#bff', `600 27px ${LAT}`); reg(A.B, 512, y, 512, 256, .8);
  grad(1024, y, 512, 256, '#fff3dc', '#ffc27a'); g.fillStyle = '#d61f3c'; for (let i = 0; i < 6; i++) { g.save(); g.translate(1150, y + 128); g.rotate(i * PI / 3); g.beginPath(); g.ellipse(0, -58, 30, 54, 0, 0, TAU); g.fill(); g.restore(); } g.fillStyle = '#ffd23c'; g.beginPath(); g.arc(1150, y + 128, 26, 0, TAU); g.fill(); flat('秋まつり', 1390, y + 112, '#7a1020', `900 62px ${JP}`); flat('10.31', 1390, y + 186, '#7a1020', `800 54px ${LAT}`); reg(A.B, 1024, y, 512, 256, .72);
  // vending machine front (right half of the last cell pair) and a poster wall
  grad(1536, y, 256, 256, '#e8f2ff', '#b8d4ff'); const cans = ['#d0202c', '#1468d8', '#f0a010', '#18904a', '#7a3ad0', '#e8e8f0', '#40200c', '#ff6aa0']; for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { const X = 1548 + i * 26, Y = y + 14 + r * 58; g.fillStyle = cans[floor(rnd() * 8)]; g.fillRect(X, Y + 6, 18, 38); g.fillStyle = '#fff8'; g.fillRect(X + 3, Y + 8, 4, 32); g.fillStyle = '#ff3a3a'; g.fillRect(X + 3, Y + 48, 12, 5); } g.fillStyle = '#26304a'; g.fillRect(1548, y + 192, 232, 52); g.fillStyle = '#0a0e1c'; g.fillRect(1560, y + 206, 150, 30); g.fillStyle = '#6affc0'; g.fillRect(1722, y + 204, 44, 14);
  const vend = []; reg(vend, 1536, y, 256, 256, 1.15); A.vend = vend[0];
  grad(1792, y, 256, 256, '#241a30', '#120c1c'); for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) { const X = 1798 + i * 62, Y = y + 6 + r * 82, h = rnd() * 360; g.fillStyle = `hsl(${h} 60% ${35 + rnd() * 35}%)`; g.fillRect(X, Y, 56, 76); g.fillStyle = `hsl(${h + 150} 70% 70%)`; g.beginPath(); g.arc(X + 28, Y + 30, 10 + rnd() * 12, 0, TAU); g.fill(); g.fillRect(X + 8, Y + 58, 40, 5); g.fillRect(X + 8, Y + 67, 26, 3); } const po = []; reg(po, 1792, y, 256, 256, .2); A.poster = po[0];
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return Object.assign(A, { tex: t });
}

/* -------------------------------------------------------- geometry builder */
class Builder {
  constructor() { this.P = []; this.N = []; this.U = []; this.A = []; this.C = []; this.D = []; this.I = []; this.K = []; this.n = 0; this.bid = 0; this.fine = 0; this.mat([.1, .1, .12]); }
  // a = [style, seed, bay, floor height]; c = [r, g, b, emissive or shop height]; d = [wall height, lit fraction, building id, gloss]
  mat(c, style = 0, em = 0, gloss = .1, seed = 0) { this.a = [style, seed, 1, 1]; this.c = [c[0], c[1], c[2], em]; this.d = [0, 0, this.bid, gloss]; return this; }
  v(x, y, z, nx, ny, nz, u, v) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.U.push(u, v); this.A.push(...this.a); this.C.push(...this.c); this.D.push(this.d[0], this.d[1], this.bid, this.d[3]); this.K.push(this.fine); return this.n++; }
  quad(a, b, c, d, n, u0 = 0, v0 = 0, u1 = 1, v1 = 1) { const i = this.n; this.v(...a, ...n, u0, v0); this.v(...b, ...n, u1, v0); this.v(...c, ...n, u1, v1); this.v(...d, ...n, u0, v1); this.I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  fan(pts, n) { const i = this.n; for (const p of pts) this.v(...p, ...n, p[0], p[2]); for (let k = 2; k < pts.length; k++) this.I.push(i, i + k - 1, i + k); }
  // box centred at c, half axes given by unit vector (tx,tz) for width; skip = bitmask of faces to leave out (1 bottom, 2 back, 4 top)
  box(cx, cy, cz, sx, sy, sz, tx = 1, tz = 0, skip = 1) {
    const X = sx / 2, Y = sy / 2, Z = sz / 2, nx = -tz, nz = tx, p = (a, b, c) => [cx + tx * a * X + nx * c * Z, cy + b * Y, cz + tz * a * X + nz * c * Z];
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), [nx, 0, nz], 0, 0, sx, sy);
    if (!(skip & 2)) this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), [-nx, 0, -nz], 0, 0, sx, sy);
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), [tx, 0, tz], 0, 0, sz, sy); this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), [-tx, 0, -tz], 0, 0, sz, sy);
    if (!(skip & 4)) this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), [0, 1, 0], 0, 0, sx, sz); if (!(skip & 1)) this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), [0, -1, 0], 0, 0, sx, sz);
  }
  // square beam between two points
  beam(p, q, w, h = w) {
    let d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; const L = hypot(...d) || 1; d = d.map(v => v / L);
    const ref = abs(d[1]) > .95 ? [1, 0, 0] : [0, 1, 0]; let s = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0]]; const l = hypot(...s); s = s.map(v => v / l); const u = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
    const at = (e, a, b) => [0, 1, 2].map(i => e[i] + s[i] * a * w / 2 + u[i] * b * h / 2);
    for (const [a0, b0, a1, b1, n] of [[-1, 1, 1, 1, u], [1, -1, -1, -1, u.map(v => -v)], [1, 1, 1, -1, s], [-1, -1, -1, 1, s.map(v => -v)]]) this.quad(at(p, a0, b0), at(p, a1, b1), at(q, a1, b1), at(q, a0, b0), n, 0, 0, w, L);
  }
  cyl(x, y, z, r0, r1, h, seg = 8, cap = true) { for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU, c = (a + b) / 2, j = this.n; const na = [cos(a), 0, sin(a)], nb = [cos(b), 0, sin(b)]; this.v(x + cos(b) * r0, y, z + sin(b) * r0, ...nb, 0, 0); this.v(x + cos(a) * r0, y, z + sin(a) * r0, ...na, 1, 0); this.v(x + cos(a) * r1, y + h, z + sin(a) * r1, ...na, 1, h); this.v(x + cos(b) * r1, y + h, z + sin(b) * r1, ...nb, 0, h); this.I.push(j, j + 1, j + 2, j, j + 2, j + 3); }
    if (cap) { const pts = []; for (let i = 0; i < seg; i++) { const a = -i / seg * TAU; pts.push([x + cos(a) * r1, y + h, z + sin(a) * r1]); } this.fan(pts, [0, 1, 0]); } }
  // rings of points (each the same length) joined with flat-shaded quads
  loft(rings, close = true) { for (let i = 0; i + 1 < rings.length; i++) { const a = rings[i], b = rings[i + 1], m = a.length; for (let k = 0; k < (close ? m : m - 1); k++) { const p = a[k], q = a[(k + 1) % m], r = b[(k + 1) % m], s = b[k], e = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], f = [s[0] - q[0], s[1] - q[1], s[2] - q[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = -(hypot(...n) || 1); n = n.map(v => v / l); this.quad(p, s, r, q, n); } } }
  // split into wedges and rings around the crossing (so frustum culling bites), fine detail apart from massing
  split() {
    const bins = new Map(), P = this.P; for (let i = 0; i < this.I.length; i += 3) { const v = this.I[i], x = P[v * 3], z = P[v * 3 + 2], r = hypot(x, z), key = (r < 48 ? 0 : r < 205 ? 1 : 2) * 100 + (floor((atan2(z, x) + PI) / TAU * 8 + .5) % 8) * 10 + this.K[v]; let b = bins.get(key); if (!b) bins.set(key, b = []); b.push(v, this.I[i + 1], this.I[i + 2]); }
    const out = []; for (const [key, I] of bins) { const map = new Map(), src = []; const idx = I.map(v => { let k = map.get(v); if (k === undefined) { k = src.length; map.set(v, k); src.push(v); } return k; }), b = new Builder(); for (const [k, n] of [['P', 3], ['N', 3], ['U', 2], ['A', 4], ['C', 4], ['D', 4]]) { const s = this[k], d = new Array(src.length * n); for (let i = 0; i < src.length; i++) for (let j = 0; j < n; j++) d[i * n + j] = s[src[i] * n + j]; b[k] = d; } b.I = idx; out.push({ fine: key % 10, ring: floor(key / 100), geometry: b.geometry() }); }
    return out.sort((a, b) => a.ring - b.ring);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.N.map(v => round(v * 127))), 3, true)); g.setAttribute('uv', f(this.U, 2)); g.setAttribute('aA', f(this.A, 4)); g.setAttribute('aC', f(this.C, 4)); g.setAttribute('aD', f(this.D, 4)); g.setIndex(this.I);
    for (const k of ['P', 'N', 'U', 'A', 'C', 'D', 'I']) this[k] = null; return g;
  }
}
const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
// keep the part of a convex polygon where n.p <= d
const clip = (poly, nx, nz, d) => { const o = [], f = p => p[0] * nx + p[1] * nz - d; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = f(p), b = f(q); if (a <= 0) o.push(p); if (a < 0 && b > 0 || a > 0 && b < 0) { const t = a / (a - b); o.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]); } }); return o; };
// edges of a footprint: n outward, T to the viewer's right, l the left end seen from outside
const edges = poly => poly.map((a, i) => { const b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], len = hypot(dx, dz) || 1e-6, n = [dz / len, -dx / len]; return { a, b, n, T: [n[1], -n[0]], len, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], at: (u, o) => [b[0] + n[1] * u + n[0] * o, b[1] - n[0] * u + n[1] * o] }; }).filter(e => e.len > .3);

/* ------------------------------------------------------------ shared GLSL */
const VCOMMON = /* glsl */`
uniform float uUpper,uCut;uniform mat4 uFall[${NC}];uniform vec4 uCutP;
varying vec3 vO,vP;varying float vBid;
// uUpper: 0 = the standing scene, 1 = only the severed tops, moved rigidly
vec3 place(vec3 p,float bid,inout vec3 n){vO=p;vBid=bid;if(uUpper>.5){if(bid<.5)return vec3(0.,-9999.,0.);mat4 m=uFall[int(bid+.5)-1];n=mat3(m)*n;return (m*vec4(p,1.)).xyz;}return p;}
`;
const COMMON = /* glsl */`
uniform float uT,uPower,uDawn,uDark,uRefl,uCut,uUpper,uTr,uTrZ,uTrGlow,uTrCool;
uniform vec3 uFlash,uFlashPos,uMoon,uKeyDir,uKeyCol,uSkyUp,uHaze,uHazeMoon,uHazeNeon,uAmbHi,uAmbLo;
uniform vec4 uLP[${NL}];uniform vec3 uLC[${NL}];uniform vec4 uCutP;
uniform sampler2D uNoise;
varying vec3 vO,vP;varying float vBid;
float sat(float x){return clamp(x,0.,1.);}
float h11(float n){return fract(sin(n*127.1+3.7)*43758.5453);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec4 nz(vec2 p){return texture2D(uNoise,p);}
float aa(float e,float w){return smoothstep(-w,w,e);}
float boxm(vec2 p,vec2 lo,vec2 hi,vec2 w){return aa(p.x-lo.x,w.x)*aa(hi.x-p.x,w.x)*aa(p.y-lo.y,w.y)*aa(hi.y-p.y,w.y);}
vec3 pal(float h){h=fract(h)*6.;return h<1.?vec3(1.,.10,.42):h<2.?vec3(.06,.72,1.):h<3.?vec3(1.,.50,.10):h<4.?vec3(.48,.16,1.):h<5.?vec3(1.,.20,.14):vec3(.10,1.,.62);}
// horizon haze in a direction
vec3 hazeCol(vec3 d){vec2 h=normalize(d.xz+1e-5);float m=max(dot(h,normalize(uMoon.xz)),0.);vec3 c=mix(uHaze,uHazeMoon,m*m*m*exp(-max(d.y,0.)*1.5));return c+uHazeNeon*exp(-max(d.y+.02,0.)*7.)*(.35+.65*uPower);}
vec3 fog(vec3 c,vec3 P){vec3 d=P-cameraPosition;float L=length(d)+1e-4,k=.016,fy=d.y*k;float a=mix(.0035,.0022,uDawn)*L*exp(-max(cameraPosition.y,0.)*k)*(abs(fy)<.002?1.:(1.-exp(-fy))/fy);
  vec3 dir=d/L;return mix(c,hazeCol(dir)*mix(1.,.72,sat(dir.y*2.)),(1.-exp(-a))*smoothstep(6.,40.,L));}
// a cheap painted city for glossy surfaces to mirror
vec3 env(vec3 r){float az=atan(r.z,r.x)*.159;vec3 c=mix(hazeCol(r)*.9,uSkyUp,sat(r.y*1.7));vec2 g=vec2(az*96.,r.y*30.);vec2 id=floor(g);float h=h21(id),b=h21(vec2(id.x,7.));float on=step(.70,h)*smoothstep(.55+b*.5,.1,abs(r.y))*step(-.05,r.y);
  vec2 f=fract(g);c+=pal(h21(id+3.)+.1)*on*boxm(f,vec2(.15),vec2(.85),vec2(.22))*uPower*.5;return c;}
float cel(float x){return .30*smoothstep(.0,.10,x)+.34*smoothstep(.34,.44,x)+.36*smoothstep(.72,.82,x);}
// painted light: stepped key, hue-shifted ambient that glows from the street up, neon spill
vec3 lit(vec3 alb,vec3 N,vec3 P,float ao,float gl){
  vec3 V=normalize(cameraPosition-P);float hh=sat(P.y/46.);
  vec4 q=nz(P.xz*.011+P.y*.006);float street=exp(-max(P.y,0.)*.055);
  vec3 lo=uAmbLo*(.75+.25*N.y)+mix(pal(q.r*1.7+.05),pal(q.g*1.9+.4),.35)*.085*uPower*street*smoothstep(.35,.62,q.g);
  vec3 a=mix(lo,uAmbHi*(.72+.38*N.y),sqrt(hh));
  vec3 L=a*mix(vec3(.55,.45,1.)*.62,vec3(1.),ao);
  L+=uKeyCol*cel(dot(N,uKeyDir)*.92+.02)*smoothstep(2.,26.,P.y+uDawn*16.)*(.25+.75*ao);
  for(int i=0;i<${NL};i++){if(uRefl>.5&&i>7)break;vec4 l=uLP[i];vec3 d=l.xyz-P;float r=length(d);if(r<l.w){float k=1.-r/l.w;L+=uLC[i]*k*k*(.12+.88*cel(sat(dot(N,d)/r*.8+.28)))*ao;}}
  {vec3 d=uFlashPos-P;float r=length(d);L+=uFlash*(1./(1.+r*r*.0035))*(.10+.9*cel(sat(dot(N,d)/max(r,.1)*.85+.18)));}
  vec3 c=alb*L;float fr=pow(1.-sat(dot(N,V)),4.);c+=(uAmbHi*.55+uKeyCol*.12)*fr*(.25+gl)*ao;return c;}
float line3(float x,float w){return exp(-x*x/(w*w));}
// removes what the slash and the bore take, returns the glow on the fresh edges
vec3 severed(vec3 P){vec3 g=vec3(0.);
  if(vBid>.5&&uCut>0.){float s=dot(vO,uCutP.xyz)-uCutP.w;if(uCut>.1){if(uUpper>.5?s<0.:s>0.)discard;}
    float sw=smoothstep(0.,14.,(uCut/.075)*190.-(vO.x+95.)),k=uCut<.1?1.:exp(-(uCut-.1)*3.4);
    float w=.10+length(P-cameraPosition)*.0016;g+=(vec3(1.,.16,.12)*line3(s,w*5.)*.9+vec3(1.,.82,.72)*line3(s,w)*6.)*sw*k;}
  if(uTr>0.&&P.z<-14.&&P.z>uTrZ){float R=P.z>-23.?sqrt(max(0.,81.-(P.z+23.)*(P.z+23.))):9.;float r=length(vec2(P.x,P.y-5.));if(r<R)discard;float e=r-R,n=nz(P.xz*.13+P.y*.1).r;
    g+=uTrGlow*(vec3(1.7,.85,3.2)*exp(-e*9.)+vec3(.42,.07,1.15)*exp(-e*(1.1+n*2.)))*(.7+.6*n);}
  if(uTr>0.&&uTr<.5){float e=length(vec3(P.x,P.y-5.,P.z-uTrZ));g+=vec3(.55,.16,1.35)*exp(-max(e-9.,0.)*.12)*.9*smoothstep(0.,.02,uTr);}
  return g;}
vec4 finish(vec3 c,vec3 P){c=fog(c,P);return vec4(max(c,0.)*(1.-uDark),1.);}
`;
// Box room behind a window: p on the opening, d the view ray (x right, y up, z inward), returns lit colour.
const ROOM = /* glsl */`
vec3 shelf(vec2 g,float h,vec3 wall){ // stocked shelves: cells of small goods between boards
  vec2 c=vec2(.21,.40),id=floor(g/c),f=fract(g/c);float a=h21(id+h*91.),r=h21(vec2(floor(id.x/5.),id.y)+h*17.);vec3 it=mix(pal(r+a*.16),vec3(.95,.92,.85),step(.62,a)*.75);float top=.50+.36*h21(id*1.7+h);
  float m=step(f.y,top)*step(.14,f.y)*step(abs(f.x-.5),.40);vec3 col=mix(wall*.30,it*(.45+.55*step(f.x,.62)),m*step(.10,a));col=mix(col,wall*.62,.30);return mix(col,vec3(.75,.66,.58),step(f.y,.10));}
vec3 room(vec3 p,vec3 dim,vec3 d,float h,vec3 lc,float shop){
  d+=vec3(equal(d,vec3(0.)))*1e-4;vec3 k=max((dim-p)/d,-p/d);float t=min(k.x,min(k.y,k.z));vec3 q=p+d*t;vec3 c;
  float hw=h11(h*7.);vec3 wall=shop>.5?(hw<.25?vec3(.44,.24,.13):hw<.45?vec3(.10,.27,.31):hw<.65?vec3(.80,.70,.58):hw<.82?vec3(.17,.14,.20):vec3(.62,.20,.24)):mix(vec3(.9,.8,.7),vec3(.6,.75,.9),hw);
  float st=shop>.5?step(.42,h11(h*31.)):step(.55,h11(h*31.));
  if(t==k.y){if(d.y>0.){vec2 g=abs(fract(q.xz/vec2(1.5,2.1))-.5);float pn=smoothstep(.27,.22,g.x)*smoothstep(.40,.35,g.y);if(shop>.5&&hw<.45)pn=smoothstep(.12,.08,length(g*vec2(1.,1.4)))*1.6;c=lc*(mix(vec3(.5),wall,shop*.6)*.8+2.0*pn);}else c=lc*(.16+.14*step(.5,fract(q.x*.8)))*(.8+.4*step(.5,fract(q.z*.8+.5*step(.5,fract(q.x*.8)))));}
  else{bool bk=t==k.z;vec2 g=bk?q.xy:q.zy;c=wall*(.50+.40*q.y/dim.y);float top=shop>.5?2.75:2.1;
    if(st>.5&&g.y<top&&(bk||shop>.5))c=mix(shelf(g,h,wall),c,step(g.y,.12));
    else if(bk){float u=g.x-dim.x*.3;c=mix(c,vec3(.10,.08,.10),step(0.,u)*step(u,.9)*step(g.y,2.05));vec2 e=abs(g-vec2(dim.x*.68,1.65));c=mix(c,pal(h*5.)*.8,step(e.x,.55)*step(e.y,.38));}
    else c*=.80;c*=lc*(bk?1.:.9);}
  float zf=dim.z*(.24+.3*h11(h*13.)),tf=(zf-p.z)/d.z;vec3 f=p+d*tf;if(tf>0.&&tf<t){float w=shop>.5?1.5:.95,u=floor(f.x/w),hh=h11(u+h*57.),fx=fract(f.x/w);float top=shop>.5?1.05+.45*hh:.55+.75*hh;
    if(shop>.5&&hh>.30&&f.y<top&&fx>.08&&fx<.92){c=lc*shelf(f.xy+hh*9.,hh,wall*.6)*.72;t=tf;}
    else if(shop<.5&&hh>.25&&fx>.06){float desk=step(abs(f.y-.72),.03)+step(f.y,.70)*(step(abs(fx-.12),.03)+step(abs(fx-.92),.03));float mon=step(abs(fx-.5),.26)*step(abs(f.y-1.02),.18)*step(.45,hh);if(desk+mon>.5){c=lc*vec3(.10,.08,.12);if(mon>.5&&hh>.7)c=vec3(.25,.55,.9)*lc.b;t=tf;}}}
  if(shop>.5){float zp=dim.z*.18,tp=(zp-p.z)/d.z;vec3 g=p+d*tp;if(tp>0.&&tp<t){vec2 e=vec2((fract(g.x/1.2)-.5)*1.2,g.y-dim.y+.75);float lamp=step(length(e*vec2(1.,1.35)),.15);c=mix(c,lc*2.6,lamp*step(.4,h11(h*3.)));c*=1.-.8*step(abs(e.x),.01)*step(.1,e.y)*step(.4,h11(h*3.));}}
  return c*(1.-.35*min(t,8.)/8.);}
`;

/* ----------------------------------------- the painted building material */
const VCITY = VCOMMON + /* glsl */`
attribute vec4 aA,aC,aD;varying vec3 vN;varying vec2 vU;varying vec4 vA,vC,vD;
void main(){vec3 n=normal;vec3 p=place(position,aD.z,n);vN=n;vP=p;vU=uv;vA=aA;vC=aC;vD=aD;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const FCITY = COMMON + ROOM + /* glsl */`
varying vec3 vN;varying vec2 vU;varying vec4 vA,vC,vD;
void main(){
  vec3 edge=severed(vP),N=normalize(vN),V=normalize(cameraPosition-vP),alb=vC.rgb,em=vec3(0.);float gl=vD.w,ao=1.;int st=int(vA.x+.5);
  vec2 fw=fwidth(vU)+1e-5;float seed=vA.y;
  if(st>=1&&st<=9){ // walls with windows
    vec3 T=vec3(N.z,0.,-N.x);vec3 d=vec3(-dot(V,T),-V.y,dot(V,N));d.z=max(d.z,.02);
    float b=vA.z,f=vA.w,shopH=vC.w,H=vD.x,y=vU.y-shopH;vec2 uv=vec2(vU.x,y);
    vec4 n1=nz(vU*.021+seed*.37),n2=nz(vec2(vU.x*.21,vU.y*.012)+seed*.71);
    float paint=floor((n1.r*.6+n2.g*.55)*6.+n1.b*.7)/6.;alb*=.74+.5*paint;alb=mix(alb,alb*vec3(.62,.66,1.05),smoothstep(.52,.75,n2.r)*.55);
    vec2 cell=floor(uv/vec2(b,f)),p=uv-cell*vec2(b,f);float lod=max(fw.x/b,fw.y/f),far=smoothstep(.16,.5,lod);
    float top=step(H-1.05,vU.y);
    if(y<0.){ // shopfront
      float sw=b>2.6?b*2.:b*3.;float id=floor(vU.x/sw);vec2 sp=vec2(vU.x-id*sw,vU.y);float h=h21(vec2(id*1.7+3.,seed*7.3)),kind=h21(vec2(id+9.,seed*5.));
      vec3 lc=mix(vec3(1.,.66,.34),mix(vec3(.72,.90,1.),pal(h*4.),step(.72,h)*.5),step(.42,h))*1.75;
      float on=step(.1,kind)*step(h21(vec2(id,seed+2.))*.96+.02,uPower)*(1.-.45*uDawn),oh=shopH-1.15;
      float open=boxm(sp,vec2(.16,.12),vec2(sw-.16,oh),fw);float mull=min(aa(abs(fract(sp.x/(sw/4.)+.5)-.5)*sw/4.-.045,fw.x),aa(abs(sp.y-2.35)-.04,fw.y));
      vec3 inside=vec3(.014,.012,.026);
      if(on>.5&&open>0.){inside=uRefl>.5?lc*.45:room(vec3(sp.x,sp.y,0.),vec3(sw,oh+.1,6.),d,h,lc,1.);inside=mix(inside,lc*.42,smoothstep(.07,.24,fw.x));}
      if(kind<.1){float sl=fract(sp.y*7.);alb=mix(alb,vec3(.16,.17,.22)*(.7+.4*sl),open);}
      else{em+=inside*open*mix(.18,1.,mull);alb*=1.-open*.92;gl=mix(gl,1.,open);}
      ao*=.55+.45*smoothstep(0.,1.2,sp.y);ao*=1.-.5*smoothstep(oh-.1,oh+.25,sp.y)*(1.-smoothstep(oh+.25,oh+.6,sp.y));
    }else if(top<.5){
      vec2 lo,hi;float rb=1.,dep=5.,litF=vD.y,mul=.05,cur=.35,flr=0.;
      if(st==1){lo=vec2(.42,.9);hi=vec2(b-.42,f-.5);rb=3.;dep=6.;flr=.55;}
      else if(st==2){lo=vec2(.55,.12);hi=vec2(b-.55,f-.62);rb=1.;dep=4.;cur=.72;}
      else if(st==3){lo=vec2(.05,.72);hi=vec2(b-.05,f-.04);rb=4.;dep=7.;flr=.6;gl=1.;}
      else if(st==4){lo=vec2(-1.,1.);hi=vec2(b+1.,f-.42);rb=4.;dep=6.;flr=.6;}
      else if(st==5){float w=step(.60,h21(vec2(floor(cell.x/2.),seed*3.)));lo=vec2(.22,.25);hi=vec2(mix(.1,b-.22,w),f-.25);rb=1.;flr=.4;cur=.5;vec2 t=p/vec2(b,f);float up=mod(cell.x+cell.y,2.);float dg=up<.5?t.x-t.y:t.x+t.y-1.;alb*=mix(1.,.78+.44*aa(dg,fw.x/b+.01),1.-far);}
      else if(st==6){lo=vec2(b*.5-.62,.85);hi=vec2(b*.5+.62,f-.62);rb=1.;dep=4.;cur=.6;}
      else if(st==7){lo=vec2(.35,.7);hi=vec2(b-.35,f-.5);rb=1.;}
      else {float w=step(h21(cell+seed*7.),.24);lo=vec2(b*.5-.42,1.2);hi=vec2(b*.5+.42*(w*2.-1.),f-.8);rb=1.;dep=3.;cur=.7;}
      float win=boxm(p,lo,hi,fw),area=max(0.,min(hi.x,b)-max(lo.x,0.))*(hi.y-lo.y)/(b*f);
      if(st==8)area*=.24;
      // relief: frame shadow under the head, sill highlight
      float fr=boxm(p,lo-vec2(.09,.10),hi+vec2(.09,.07),fw)*(1.-win);alb=mix(alb,alb*1.5+.015,fr*(1.-far)*step(.5,win+fr));
      // cladding
      if(st==6||st==2){vec2 g=vU/vec2(.24,.075);g.x+=.5*mod(floor(g.y),2.);vec2 e=abs(fract(g)-.5);float j=max(smoothstep(.44,.49,e.x),smoothstep(.36,.46,e.y));alb*=mix(1.,.72,j*(1.-smoothstep(.12,.4,fw.y/.075)));alb*=.9+.2*h21(floor(g))*(1.-far);}
      else{vec2 e=min(p,vec2(b,f)-p);alb*=1.-.38*(1.-far)*(1.-aa(min(e.x,e.y)-.025,fw.x));}
      ao*=mix(1.,.62,(1.-smoothstep(0.,.55,f-p.y))*.8);
      float rid=floor(cell.x/rb);vec2 rk=vec2(rid*7.+cell.y*131.,seed*17.+cell.y);float h=h21(rk),hf=h21(vec2(cell.y*3.,seed*11.));
      float lf=mix(litF,step(hf,litF*1.15)*.86+.06,flr)*(1.-.72*uDawn);float on=step(h,lf)*step(h21(rk+4.)*.96+.02,uPower);
      float ch=h21(rk+17.);vec3 lc=ch<.50?vec3(1.,.62,.28):ch<.72?vec3(1.,.80,.52):ch<.90?vec3(.62,.86,1.):pal(ch*9.);if(flr>0.)lc=mix(lc,hf<.5?vec3(.70,.88,1.):vec3(1.,.78,.46),.75);
      lc*=.55+.75*h21(rk+31.);
      vec3 g=vec3(.012,.014,.032),R0=reflect(-V,N);float cu=h21(cell+seed*3.1);
      if(on>.5){g=lc*.42;if(far<.98&&win>0.&&uRefl<.5){vec3 rp=vec3((cell.x-rid*rb)*b+p.x,p.y,0.);g=mix(room(rp,vec3(rb*b,f-.05,dep),d,h,lc,0.),g,far);}
        if(cu<cur){float c0=h21(cell+seed*9.);float side=boxm(p,lo,vec2(mix(lo.x,hi.x,.2+c0*.8),hi.y),fw);float bl=st==2||st==6?.8+.2*sin(p.x*26.):.75+.25*step(.3,fract(p.y*9.));if(st!=2&&st!=6)side=step(mix(hi.y,lo.y,c0),p.y);g=mix(g,lc*.50*bl,side*.92);}}
      float fre=.05+.95*pow(1.-sat(dot(N,V)),5.);g+=env(R0)*fre*(st==3?1.25:.8)*(uRefl>.5?0.:1.);
      g+=uFlash*.05+uKeyCol*.05*smoothstep(.5,.62,n1.r)*(.3+.7*sat(vU.y/40.));
      float mu=1.;if(st==1||st==2||st==4||st==6)mu=aa(abs(p.x-b*.5)-.045,fw.x);if(st==4)mu*=aa(min(p.x,b-p.x)-.045,fw.x);g*=mix(1.,mix(.22,1.,mu),1.-far);
      win=mix(win,area,far);em+=g*win;alb*=1.-win;
      if(st==5){float ln=1.-aa(min(p.x,b-p.x)-.07,fw.x);float run=.55+.45*sin(cell.x*.9-uT*1.3+vU.y*.10);ln*=step(.5,mod(cell.x,2.));em+=pal(seed*.37+floor(cell.x/9.)*.17)*mix(ln,.07/b,far)*uPower*2.2*run*step(h11(seed+cell.x)*.9,uPower);float bd=(1.-aa(abs(p.y-.12)-.05,fw.y))*step(mod(cell.y,4.),.5);em+=vec3(1.,.62,.36)*bd*uPower*.9*(1.-.6*uDawn);}
      ao*=1.-win;
    }else{alb*=.8;ao*=.9;}
    alb*=.80+.20*smoothstep(0.,2.5,vU.x);
  }else if(st==10){ // roofs
    vec4 q=nz(vP.xz*.06);alb*=.7+.6*floor(q.r*5.)/5.;gl=.9*smoothstep(.5,.56,q.g);
  }else if(st==12)em=vC.rgb*vC.w; // self-powered light
  else if(st==13)em=vC.rgb*vC.w*(.012+uPower); // mains light
  else if(st==14)em=vC.rgb*vC.w*(.06+.94*smoothstep(.0,.25,sin(uT*2.2+seed*6.3)))*(.2+.8*uPower); // blinking
  else if(st==15){ // car paint
    vec3 r=reflect(-V,N);float fre=.05+.70*pow(1.-sat(dot(N,V)),4.);em+=env(r)*fre;gl=.35;alb*=.55+.45*smoothstep(-.2,.9,N.y);alb*=.45+.55*smoothstep(.35,.75,vP.y);
  }else if(st==16){vec3 r=reflect(-V,N);em+=env(r)*(.10+.9*pow(1.-sat(dot(N,V)),3.));alb=vec3(.008,.009,.016);}
  else{vec4 q=nz((vU+seed)*.17);alb*=.78+.42*floor((q.r*.7+q.b*.3)*5.)/5.;ao*=.75+.25*smoothstep(0.,.5,vP.y);}
  vec3 c=lit(alb,N,vP,ao,gl);
  // rain sheen: a thin bright film on wet ledges and glossy faces
  c+=env(reflect(-V,N))*gl*.10*pow(1.-sat(dot(N,V)),2.)*(1.-.6*uDawn)*step(uRefl,.5);
  gl_FragColor=finish(c+em+edge,vP);
}`;

/* -------------------------------------------------------- signs & screens */
const VSIGN = VCOMMON + /* glsl */`
attribute vec4 aS;varying vec3 vN;varying vec2 vU;varying vec4 vS;
void main(){vec3 n=normal;vec3 p=place(position,aS.w,n);vN=n;vP=p;vU=uv;vS=aS;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
// aS = intensity, flicker seed, side light amount, building id
const FSIGN = COMMON + /* glsl */`
varying vec3 vN;varying vec2 vU;varying vec4 vS;uniform sampler2D uSigns;
void main(){vec3 e=severed(vP);vec3 t=texture2D(uSigns,vU).rgb;float on=step(h11(vS.y)*.96+.02,uPower);
  float fl=1.;if(h11(vS.y*3.1)<.10)fl=.35+.65*step(.35,h11(floor(uT*11.)+vS.y*7.));if(uCut>.1&&vBid>.5)fl*=step(.45,h11(floor(uT*17.)+vS.y));
  vec3 c=t*vS.x*on*fl*(1.-.55*uDawn);c+=lit(t*.35+.01,normalize(vN),vP,1.,.4);
  gl_FragColor=finish(c+e,vP);}`;
// aS = program, seed, width in metres, building id ; uv in metres
const FSCREEN = COMMON + /* glsl */`
varying vec3 vN;varying vec2 vU;varying vec4 vS;uniform sampler2D uSigns;uniform vec4 uGlyph[8],uGlyphQ[8];
float sdc(vec2 p,float r){return length(p)-r;}
vec3 prog(int k,vec2 p,float asp,float t){ // p in -1..1 horizontally, y scaled by aspect
  float r=length(p),a=atan(p.y,p.x);vec3 c;
  if(k==0){ // lantern face
    c=mix(vec3(.30,.02,.42),vec3(1.,.22,.05),smoothstep(-asp,asp,-p.y+.25*sin(p.x*2.+t*.6)));vec2 q=p*1.12;q.y+=.05*sin(t*1.7);
    float body=1e3;for(int i=-2;i<=2;i++){float x=float(i)*.27;body=min(body,length((q-vec2(x,0.))/vec2(.42,.66+.05*cos(x*3.)))-1.);}
    c+=vec3(1.,.35,.05)*exp(-max(body,0.)*3.)*.5;float rib=.75+.25*cos(q.x*11.);c=mix(c,vec3(1.,.34,.03)*rib*(1.1-.35*q.y),smoothstep(.03,.0,body));
    vec2 e=vec2(abs(q.x)-.33,q.y-.16);float bl=smoothstep(.96,.99,sin(t*1.3)*.5+.5);float eye=max(abs(e.x)*1.2+e.y*.7-.18,-e.y-.12+.2*bl);
    float m=max(length(vec2(q.x*.82,q.y+.02))-.50,-(length(vec2(q.x*.72,q.y-.26))-.56));m=max(m,q.y+.10);float te=step(.5,fract(q.x*3.2+.25))*step(-.36,q.y+.12*q.x*q.x);
    float f=min(eye,m);c=mix(c,vec3(1.6,1.25,.35),smoothstep(.02,.0,f)*(1.-.8*te*step(m,.02)));c=mix(c,vec3(.1,.5,.2),step(abs(q.x-.05*sin(q.y*8.)),.07)*step(.62,q.y)*step(q.y,.9));}
  else if(k==1){ // turning petals
    float n=8.,s=0.;c=mix(vec3(.02,.05,.30),vec3(.0,.42,.62),smoothstep(1.5,.0,r));for(int i=0;i<5;i++){float fi=float(i),rr=fract(fi*.2+t*.07);float pet=abs(sin((a+t*(.12+.07*fi)*(mod(fi,2.)*2.-1.))*n*.5));float e=r-rr*1.7*(.65+.35*pet);float w=smoothstep(.05,.03,abs(e))+.35*smoothstep(.0,-.3,e)*step(e,0.);c+=mix(vec3(1.,.05,.55),vec3(.1,.95,1.),fract(fi*.37+t*.05))*w*(1.-rr)*1.2;}
    c+=vec3(1.4,1.2,1.5)*smoothstep(.16,.12,r+.02*sin(t*3.));}
  else if(k==2){ // rushing diagonals and one huge character
    float u=p.x*.8+p.y+t*.9;float b=floor(u*3.);c=mix(vec3(.55,.0,.30),vec3(1.,.55,.05),h11(b));c=mix(c,vec3(.10,.02,.25),step(.62,h11(b+7.)));c*=.75+.25*step(.12,fract(u*3.));
    float gi=floor(t*.8);vec4 g=uGlyphQ[int(mod(gi,8.))];vec2 q=p*vec2(.46,.46)*(1.+.12*fract(t*.8))+.5;if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){vec3 s=texture2D(uSigns,mix(g.xy,g.zw,q)).rgb;float l=dot(s,vec3(.33));c=mix(c,vec3(1.5,1.45,1.3),step(.55,l)*.85);}}
  else if(k==3){ // striped sun over a wire sea
    float y=p.y/asp;c=mix(vec3(.95,.10,.45),vec3(.10,.04,.38),smoothstep(-.1,.9,y));vec2 q=p-vec2(0.,.12*asp);float s=length(q);float cutl=step(.28+.3*q.y,fract(q.y*7.-t*.35))+step(.18,q.y);c=mix(c,mix(vec3(1.5,.35,.30),vec3(1.6,1.2,.25),sat(q.y*1.2+.5)),smoothstep(.61,.595,s)*min(cutl,1.));
    if(y<-.25){float z=.35/(-.18-y);vec2 g=vec2(p.x*z*2.,z*2.+t*1.4);vec2 e=abs(fract(g)-.5);c=vec3(.05,.01,.16)+vec3(.1,.85,1.1)*(smoothstep(.42,.5,e.x)+smoothstep(.40,.5,e.y))*exp(-z*.12);}}
  else if(k==4){ // level bars
    float n=14.,x=(p.x*.5+.5)*n,i=floor(x);float v=.35+.32*sin(t*2.6+i*.8)+.25*sin(t*4.1-i*1.7)*h11(i);float y=(p.y/asp*.5+.5);float seg=step(.22,fract(y*26.))*step(.14,fract(x));c=vec3(.01,.02,.07)+mix(vec3(.05,.9,1.),vec3(1.,.1,.5),smoothstep(.1,.8,y))*step(floor(y*26.)/26.,v)*seg*1.4;c+=vec3(.05,.10,.3)*seg*.35;}
  else{ // slow ink in water
    vec2 q=p*.16+vec2(t*.008,-t*.013);vec4 w=nz(q);vec4 z=nz(q*1.7+w.rg*.35+t*.006);float l=z.r*.65+w.g*.5;c=mix(vec3(.02,.02,.16),vec3(.0,.55,.85),smoothstep(.35,.6,l));c=mix(c,vec3(1.,.12,.55),smoothstep(.55,.72,z.g));c=mix(c,vec3(1.5,1.3,1.1),smoothstep(.030,.0,abs(l-.58)));}
  return c;}
void main(){vec3 e=severed(vP);vec2 m=vU;float id=vS.x,w=vS.z;vec3 c;vec2 fw=fwidth(m)+1e-5;
  float gt=floor(uT*9.),gl=step(.965,h11(gt+id*3.))*step(.6,h21(vec2(floor(m.y*1.2),gt)));m.x+=gl*(h11(gt)-.5)*w*.25;
  float led=.11;vec2 q=(floor(m/led)+.5)*led;q=mix(q,m,smoothstep(.25,.8,max(fw.x,fw.y)/led));
  if(id>9.5){ // ticker ribbon : height 1.6 m
    float hi=vS.y*vS.z,x=q.x/(hi*4.2)+uT*.16+id;float i=floor(x);vec4 g=uGlyph[int(mod(i,8.))];vec2 f=vec2(fract(x),clamp(q.y/hi*1.16-.08,0.,1.));vec3 s=texture2D(uSigns,vec2(mix(g.x,g.z,f.x),mix(g.y,g.w,f.y))).rgb;c=mix(vec3(.02,.01,.04),pal(vS.y*.31+i*.17)*1.5,step(.26,dot(s,vec3(.333))));}
  else{float asp=vS.y;vec2 p=vec2(q.x/w*2.-1.,(q.y/w*2.-asp));float slot=uT/7.+id*.37;c=prog(int(mod(id+floor(slot),6.)),p,asp,uT+id*11.);
    float wipe=smoothstep(.0,.05,fract(slot));c=mix(vec3(1.4),c,wipe);vec2 ed=min(vec2(q.x,q.y),vec2(w-q.x,asp*w-q.y));c*=.55+.45*smoothstep(0.,1.2,min(ed.x,ed.y));}
  vec2 g=abs(fract(m/led)-.5);float dots=smoothstep(.5,.30,g.x)*smoothstep(.5,.30,g.y)*1.5;c*=mix(dots,1.,smoothstep(.22,.6,max(fw.x,fw.y)/led));
  c*=.90+.10*sin(m.y*2.2-uT*5.);c*=1.+.35*smoothstep(.97,1.,sin(m.y*.35-uT*1.1));
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN);float an=.62+.38*sat(dot(N,V)*1.6);
  float on=uPower*step(h21(floor(m/vec2(1.28,.96))+id)*.9,uPower);if(uCut>.1&&vBid>.5)on*=step(.5,h21(vec2(floor(uT*14.),floor(m.y/1.9))));
  c=c*1.65*an*on*(1.-.45*uDawn)+vec3(.006,.007,.014)+env(reflect(-V,N))*.06;
  gl_FragColor=finish(c+e,vP);}`;

/* ------------------------------------------------------------- wet ground */
const VROAD = /* glsl */`attribute vec4 aS;varying vec3 vO,vP,vN;varying float vBid;varying vec4 vS,vR;uniform mat4 uTexM;
void main(){vP=vO=position;vBid=0.;vN=normal;vS=aS;vR=uTexM*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
// aS.x: 0 carriageway, 1 pavement, 2 kerb face
const FROAD = COMMON + /* glsl */`
varying vec3 vN;varying vec4 vS,vR;uniform mat4 uTexM;uniform sampler2D uRef;uniform float uRain,uRainT;
float stripe(float x,float per,float w,float f){float d=abs(fract(x/per)-.5)*per;return mix(aa(w*.5-d,f),w/per,smoothstep(.3,.8,f/per));}
float band(float x,float a,float b,float f){return aa(x-a,f)*aa(b-x,f);}
vec2 rings(vec2 p,float t){vec2 n=vec2(0.);for(int k=0;k<3;k++){float fk=float(k);vec2 g=p*(1.25+fk*.75)+fk*vec2(3.7,9.1);vec2 c=floor(g),f=fract(g);float h=h21(c+fk*17.);float tt=t*(1.15+.3*h)+h*7.;float ph=fract(tt),id=floor(tt);vec2 o=h22(c+id*1.37+fk*5.)*.44+.28;vec2 d=f-o;float r=length(d)+1e-4,R=ph*.27;
  float w=.028+.02*ph;float x=(r-R)/w;n+=d/r*x*exp(-x*x)*(1.-ph)*(1.-ph)*2.2;}return n;}
void main(){
  vec3 e=severed(vP),P=vP,N=normalize(vN),V=normalize(cameraPosition-P);float D=length(cameraPosition-P);int kind=int(vS.x+.5);
  vec2 x=P.xz;float f=max(length(dFdx(x)),length(dFdy(x)))*.7+1e-4;float near=1.-smoothstep(12.,45.,D);
  vec4 n0=nz(x*.018),n1=nz(x*.11),n2=nz(x*.9),n3=nz(x*3.1);
  vec3 alb;float pud,rough;vec3 em=vec3(0.);
  if(kind==0){
    float g=n0.r*.5+n1.g*.3+n2.b*.2;alb=vec3(.040,.043,.060)*(.70+.7*floor(g*7.)/7.);
    // old repairs, wheel tracks
    vec2 pc=floor(x/vec2(7.3,9.1)+vec2(.3,.7));vec2 pf=x-(pc-vec2(.3,.7)+h22(pc)*.35+.1)*vec2(7.3,9.1);float pt=step(h21(pc+3.),.42)*band(pf.x,0.,1.6+2.2*h21(pc),f)*band(pf.y,0.,1.2+3.*h21(pc+9.),f);alb=mix(alb,vec3(.026,.028,.042),pt*.75);
    // cracks
    float cr=abs(n0.g-.5)+.10*abs(n1.r-.5)+.035*abs(n2.r-.5);float ck=(1.-smoothstep(.0035,.0075+f*.05,cr))*smoothstep(.45,.6,n1.g)*near;
    // paint
    float ax=abs(x.x),az=abs(x.y),pa=0.;
    pa=max(pa,band(az,13.3,17.6,f)*band(ax,0.,11.,f)*stripe(x.x,.95,.48,f));pa=max(pa,band(ax,13.3,17.6,f)*band(az,0.,11.,f)*stripe(x.y,.95,.48,f));
    vec2 q=vec2(x.x+x.y,x.x-x.y)*.70711;float in_=band(max(ax,az),-1.,12.6,f);
    float dg=band(abs(q.y),-1.,2.25,f)*band(abs(q.x),-1.,16.8,f)*stripe(q.x,1.05,.52,f);
    float dg2=band(abs(q.x),-1.,2.25,f)*band(abs(q.y),3.15,16.8,f)*stripe(q.y,1.05,.52,f);pa=max(pa,max(dg,dg2)*in_);
    float nar=smoothstep(60.,78.,az),hw=mix(10.6,5.2,nar);
    if(az>18.&&ax<12.){float sd=x.x*sign(-x.y);pa=max(pa,band(az,19.4,19.9,f)*band(sd,.35,hw,f));pa=max(pa,band(az,19.9,900.,f)*band(abs(ax-.17),-1.,.075,f));pa=max(pa,band(az,21.5,72.,f)*band(abs(ax-5.3),-1.,.075,f)*step(.5,fract(x.y/10.)));pa=max(pa,band(az,19.9,900.,f)*band(abs(ax-hw+.35),-1.,.07,f));}
    if(ax>18.&&az<12.){float sd=x.y*sign(x.x);pa=max(pa,band(ax,19.4,19.9,f)*band(sd,.35,10.6,f));pa=max(pa,band(ax,19.9,900.,f)*band(abs(az-.17),-1.,.075,f));pa=max(pa,band(ax,21.5,900.,f)*band(abs(az-5.3),-1.,.075,f)*step(.5,fract(x.x/10.)));pa=max(pa,band(ax,19.9,900.,f)*band(abs(az-10.3),-1.,.07,f));}
    float worn=(1.-.55*smoothstep(.60,.78,nz(x*1.7).b*.55+n2.g*.5))*(1.-.8*(1.-smoothstep(.0,.035,abs(nz(x*.27).r-.5)))*smoothstep(.45,.6,n1.r))*(.66+.34*smoothstep(.3,.55,n1.g));pa*=mix(worn,.82,smoothstep(.02,.15,f))*(1.-pt*.6)*(1.-ck*.9);
    alb=mix(alb,vec3(.40,.44,.54)*(.75+.35*n1.r+.12*n3.b),pa);alb*=1.-ck*.85;
    // manholes
    if(D<40.)for(int i=0;i<6;i++){vec2 c=i==0?vec2(4.6,-7.4):i==1?vec2(-6.8,3.9):i==2?vec2(-3.4,-26.):i==3?vec2(27.,3.4):i==4?vec2(7.6,9.1):vec2(-29.,-4.);vec2 d=x-c;float r=length(d);if(r<.62){vec2 h=abs(fract(d*7.)-.5);float pat=step(.30,max(h.x,h.y));float rim=band(r,.47,.52,f)+band(r,.36,.38,f);alb=mix(alb,vec3(.07,.075,.10)*(.6+.8*pat*(1.-rim)),aa(.55-r,f));}}
    pud=smoothstep(.50,.56,n0.r*.62+n1.r*.30+n0.g*.12);pud*=1.-.25*pa;
    rough=mix(.62+.35*n2.g,.0,pud)*(1.-.30*pa);
  }else{
    vec2 q=x/vec2(.6,.6);vec2 id=floor(q);vec2 g=abs(fract(q)-.5);float j=smoothstep(.485-f*1.5,.495,max(g.x,g.y))*(1.-smoothstep(.05,.2,f));float h=h21(id);alb=mix(vec3(.105,.095,.12),vec3(.075,.075,.105),step(.6,h))*(.8+.35*h)*(1.-.55*j)*(.75+.5*n1.r);
    vec2 a=abs(x)-11.;float k=min(a.x,a.y);float kd=k>4.6?k:4.6-length(max(4.6-a,0.));if(max(a.x,a.y)<44.){float tb=band(kd,.75,1.05,f);vec2 dt=abs(fract(x*7.)-.5);alb=mix(alb,vec3(.62,.44,.06)*(.75+.3*step(length(dt),.28)*near),tb*.9);}
    if(kd<.18&&kd>-.1&&kind==1)alb=vec3(.20,.20,.25);
    if(kind==2)alb=vec3(.17,.17,.22)*(.6+.4*step(.03,fract(x.x*.5+x.y*.5)));
    pud=smoothstep(.55,.62,n0.g*.6+n1.r*.4)*.85;rough=.5+.4*h;
  }
  // wet film: mirrored city, smeared by the asphalt, broken by rain rings
  vec2 rp=vec2(0.);if(uRain>.01&&D<26.)rp=rings(x,uRainT)*uRain*(1.-smoothstep(12.,26.,D));
  vec2 mic=(vec2(n3.b,n2.b)-.5)*rough+(nz(x*.33).rg-.5)*(.22+.2*rough);
  vec2 nn=mic*.55+rp*(.16+.22*pud);vec3 Nw=normalize(vec3(nn.x,1.,nn.y));
  vec2 uv=vR.xy/vR.w;vec2 off=vec2(nn.x,nn.y)*vec2(.12,.20)*min(1.,9./D+.25);uv+=off;
  float spread=mix(.010,.085,rough)*(.55+.45*min(1.,14./D)),lod=mix(.4,3.2,rough);vec3 R=vec3(0.);float w=0.;float ji=(n3.b-.5)*.9;
  for(int i=0;i<7;i++){float k=(float(i)-2.7+ji)/3.5;float g=exp(-k*k*1.7);vec2 u=uv+vec2((h11(float(i)+.3)-.5)*spread*.18,k*spread);R+=min(textureLod(uRef,u,lod).rgb,vec3(7.))*g;w+=g;}R/=w;
  float nv=sat(dot(N,V));float F=mix(.16,.95,pow(1.-nv,2.6));float film=mix(.50,1.,pud)*(kind==0?1.:kind==1?.62:.3);film*=mix(.45,1.,max(uRain,1.-uDawn*.4));
  vec3 al=alb*mix(1.,.55,pud);vec3 c=lit(al,N,P,1.,.0);
  c=mix(c,R*vec3(.96,.97,1.06),F*film);c+=R*film*.05;
  // crisp glints on ripple crests and grains
  float gl=max(0.,rp.x*.7-rp.y*.7);c+=(R*.7+uAmbHi*1.2)*gl*(.25+pud*.6);
  c+=R*smoothstep(.74,.80,n3.b)*(1.-pud)*near*.5;
  gl_FragColor=finish(c+em+e,P);}`;

/* -------------------------------------------------------------------- sky */
const VSKY = /* glsl */`varying vec3 vO,vP;varying float vBid;varying vec3 vD;void main(){vD=position;vO=vP=position;vBid=0.;vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);gl_Position=p.xyww;}`;
const FSKY = COMMON + /* glsl */`
varying vec3 vD;uniform vec3 uSunCol,uCloudLo,uCloudHi;uniform float uMoonK;
vec4 snz(vec2 p){p=p*512.+.5;vec2 i=floor(p),f=fract(p);p=(i+f*f*(3.-2.*f)-.5)/512.;return textureLod(uNoise,p,0.);}
float cl(vec2 p,float t){vec2 w=vec2(t*.0016,t*.0005);float a=snz(p*.045+w).r,b=snz(p*.13+w*1.8+.3).g,c=snz(p*.37+w*2.7).r;return a*.62+b*.26+c*.14;}
void main(){vec3 d=normalize(vD);float y=max(d.y,0.);vec3 hz=hazeCol(d);
  vec3 mid=mix(hz,uSkyUp,.55)*1.05;vec3 c=mix(hz,mid,smoothstep(0.,.20,y));c=mix(c,uSkyUp,smoothstep(.12,.62,y));
  // stars
  vec3 s=d*150.;vec3 id=floor(s);float h=h21(id.xy+id.z*17.);vec3 sf=fract(s)-.5;c+=vec3(.8,.9,1.2)*step(.992,h)*smoothstep(.22,.0,length(sf))*(.6+.4*sin(uT*2.+h*900.))*sat(d.y*3.)*uMoonK;
  // moon with maria, stepped halo
  float m=acos(clamp(dot(d,uMoon),-1.,1.)),mr=.074;vec3 T=normalize(cross(vec3(0.,1.,0.),uMoon)),B=cross(uMoon,T);vec2 mp=vec2(dot(d,T),dot(d,B))/mr;
  float mar=snz(mp*.085+vec2(.31,.23)).r*.75+snz(mp*.30+.2).g*.25;vec3 mc=mix(vec3(1.75,1.80,1.95),vec3(.80,.98,1.45),smoothstep(.45,.49,mar));mc=mix(mc,vec3(.52,.68,1.18),smoothstep(.57,.60,mar));mc*=.62+.38*smoothstep(1.35,.55,length(mp-vec2(-.35,.35)));mc+=.35*exp(-dot(mp-vec2(.42,-.45),mp-vec2(.42,-.45))*60.);
  float disk=smoothstep(mr,mr-.0016,m);c=mix(c,mc,disk*uMoonK);
  vec3 halo=uHazeMoon*(1.6*exp(-max(m-mr,0.)*13.)+.75*exp(-m*3.2));halo+=uHazeMoon*.35*smoothstep(.012,.0,abs(m-mr*2.4)-.004);c+=halo*uMoonK*(1.-disk);
  // dawn sun glow low on the avenue
  float sg=max(dot(normalize(d*vec3(1.,1.6,1.)),normalize(vec3(uMoon.x,.02,uMoon.z))),0.);c+=uSunCol*(pow(sg,7.)*.55+pow(sg,60.)*1.1)*uDawn;
  // clouds: high broken deck and a low bank, silver edges toward the moon
  if(d.y>-.02){vec2 mdir=uMoon.xz/(uMoon.y+.16);
    for(int k=0;k<2;k++){float fk=float(k);vec2 p=d.xz/(max(d.y,0.)+.16-.05*fk)*(1.+fk*.9)+fk*vec2(4.3,7.7);float t=uT*(1.+fk*1.3);vec2 to=normalize(mdir-p*.999+1e-4);
      float n=cl(p*1.35,t),n2=cl(p*1.35+to*.35,t);float cov=mix(.50,.455,fk);float a=smoothstep(cov,cov+.045,n);float thick=smoothstep(cov,cov+.24,n);float ed=sat((n-n2)*7.+.12);
      float prox=exp(-m*2.1);vec3 cc=mix(uCloudHi,uCloudLo,floor(thick*4.+.5)/4.);cc+=uKeyCol*(.10+.9*prox)*(step(.16,ed)*.35+step(.42,ed)*.55)*(1.-thick*.75)*1.1;cc+=uHazeNeon*.55*exp(-y*3.)*(1.-thick*.4);cc+=uSunCol*uDawn*(step(.1,ed)*.30+.22*pow(sg,3.));
      c=mix(c,cc,a*mix(.80,.92,fk)*smoothstep(-.02,.13,d.y)*(1.-disk*.55*uMoonK));}}
  c=mix(c,hz,exp(-y*17.));c+=uFlash*.018*exp(-y*3.);
  gl_FragColor=vec4(max(c,0.)*(1.-uDark),1.);}`;

/* ------------------------------------------------------ rain and splashes */
const VRAIN = /* glsl */`attribute vec4 aR;uniform float uRain,uRainT,uFreeze,uPix;varying vec2 vQ;varying float vA,vS2;varying vec3 vW;varying float vH;
void main(){vec3 box=vec3(30.,20.,30.);vec3 vel=vec3(-1.6,-15.,.9)*(.82+.36*aR.w);vec3 p=aR.xyz*box+vel*uRainT;p=mod(p-cameraPosition+box*.5,box)-box*.5+cameraPosition;
  vec3 V=cameraPosition-p;float D=length(V);V/=D;vec3 ax=normalize(mix(normalize(vel),vec3(0.,-1.,0.),uFreeze));vec3 sd=normalize(cross(ax,V)+1e-5);
  float slim=step(.62,fract(aR.w*37.));float bead=mix(.021,.012,slim)*(.6+.9*fract(aR.w*13.));float minw=D*uPix*.75;float w=mix(.0045,bead,uFreeze);float k=min(1.,w/minw);w=max(w,minw);float len=mix(.42+.25*aR.w,bead*mix(1.15,7.,slim),uFreeze);len=max(len,minw);vS2=slim;
  vec3 up=mix(ax,cross(V,sd),uFreeze*.6);p+=sd*position.x*w+up*position.y*len;vQ=position.xy;vH=aR.w;vW=p;
  vA=k*step(aR.w*.98,uRain)*step(fract(aR.w*53.),mix(.56,1.,uFreeze))*smoothstep(.6,mix(3.4,1.3,uFreeze),D)*(1.-smoothstep(9.,15.,D)*.8);if(p.y<0.||uRain<.005)vA=0.;gl_Position=vA>0.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);}`;
const FRAIN = COMMON.replace('varying vec3 vO,vP;varying float vBid;', '#define vP vec3(0.)\n#define vO vec3(0.)\n#define vBid 0.') + /* glsl */`
varying vec2 vQ;varying float vA,vS2;varying vec3 vW;varying float vH;uniform float uFreeze;
void main(){vec3 c=uAmbHi*1.1+uHazeMoon*.6;for(int i=0;i<8;i++){vec4 l=uLP[i];float r=length(l.xyz-vW);float k=max(0.,1.-r/(l.w*1.15));c+=uLC[i]*k*k*.55;}c+=uFlash*.25/(1.+.01*dot(uFlashPos-vW,uFlashPos-vW));
  float st=(1.-abs(vQ.x))*(1.-vQ.y*vQ.y)*.30;float r=length(vQ);float bd=smoothstep(1.,.8,r)*(.10+1.2*smoothstep(.45,.95,r)*smoothstep(.4,-.9,vQ.y))+2.6*smoothstep(.30,.12,length(vQ-vec2(-.28,.38)));
  bd=mix(bd*1.7,(1.-abs(vQ.x))*(1.-vQ.y*vQ.y)*(.5+1.1*smoothstep(.2,-.8,vQ.y)),vS2);gl_FragColor=vec4(c*mix(st,bd,uFreeze)*vA*(1.-uDark),1.);}`;
const VSPLASH = /* glsl */`attribute vec4 aR;uniform float uRain,uRainT;varying vec2 vQ;varying float vA,vPh;varying vec3 vW;
float h11(float n){return fract(sin(n*127.1+3.7)*43758.5453);}
void main(){float tt=uRainT*2.6+aR.w*9.,id=floor(tt);vPh=fract(tt);vec2 b=vec2(34.);vec2 q=vec2(h11(aR.x*91.+id*.713),h11(aR.y*77.+id*.377))*b;vec2 c=cameraPosition.xz;q=mod(q-c+b*.5,b)-b*.5+c;vec3 p=vec3(q.x,.01,q.y);float D=length(cameraPosition-p);
  vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-p));float s=(.035+.045*aR.z);p+=r*position.x*s+vec3(0.,1.,0.)*(position.y*.5+.5)*s*1.5;vQ=position.xy;vW=p;vA=step(aR.w,uRain)*smoothstep(12.,4.,D)*(1.-vPh);if(max(abs(q.x),abs(q.y))>11.&&min(abs(q.x),abs(q.y))>11.)p.y+=.15;
  gl_Position=vA>0.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);}`;
const FSPLASH = FRAIN.slice(0, FRAIN.indexOf('varying vec2 vQ;')) + /* glsl */`
varying vec2 vQ;varying float vA,vPh;varying vec3 vW;
void main(){vec3 c=uAmbHi*1.2+uHazeMoon*.5;for(int i=0;i<8;i++){vec4 l=uLP[i];float k=max(0.,1.-length(l.xyz-vW)/(l.w*1.1));c+=uLC[i]*k*k*.5;}
  float y=vQ.y*.5+.5,x=abs(vQ.x);float h=.25+.6*sin(vPh*3.1);float cr=0.;for(int k=0;k<7;k++){float a=(float(k)-3.)/3.,s=1.-.35*a*a;vec2 q=vec2(a*(.12+.8*vPh),3.4*vPh*(1.-vPh)*s*(.75+.25*h11(float(k)+2.))+.04);vec2 e=(vQ.xy*vec2(1.,.5)+vec2(0.,.5)-q)*vec2(1.,.8);cr+=exp(-dot(e,e)*(260.+500.*h11(float(k)+vW.x)))*2.2*step(.25,h11(float(k)*3.+floor(vW.z*50.)));}cr+=exp(-abs(vQ.y+.97)*22.)*smoothstep(.15+vPh*.8,.05+vPh*.6,x)*.35;
  gl_FragColor=vec4(c*cr*vA*.75*(1.-uDark),1.);}`;

/* ------------------------------------- glow sprites, light cones, haze */
const VGLOW = /* glsl */`attribute vec4 aG,aC;attribute vec3 aX;uniform float uCut;uniform vec4 uCutP;uniform float uTrZ,uTr;varying vec2 vQ;varying vec3 vC;varying float vK,vSz;varying vec3 vO,vP;varying float vBid;
void main(){vec3 p=aG.xyz;float s=aG.w;vSz=min(s*.45,p.y*1.2)+.02;vec3 V=normalize(cameraPosition-p);float D=length(cameraPosition-p);vBid=0.;
  float k=1.;if(aX.y>.5&&uCut>.1&&dot(p,uCutP.xyz)>uCutP.w)k=max(0.,1.-(uCut-.1)*22.);if(uTr>0.&&p.z<-14.&&p.z>uTrZ&&length(vec2(p.x,p.y-5.))<9.5)k=0.;
  vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  p+=V*min(s*.35,D*.4)+(r*position.x*(aX.z>0.?aX.z:1.)+u*position.y)*s;vQ=position.xy;vC=aC.rgb;vK=aC.w*k;vO=vP=p;vK*=smoothstep(s*.25,s*1.1,D);vBid=aX.x;gl_Position=vK>0.?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);}`;
const FGLOW = COMMON + /* glsl */`varying vec2 vQ;varying vec3 vC;varying float vK,vSz;
void main(){float r=length(vQ);float g=pow(max(1.-r,0.),2.6);float on=vBid<-.5?1.:step(h11(vBid)*.96+.02,uPower);float L=length(vP-cameraPosition);float n=.75+.5*nz(vP.xy*.012+vP.z*.01+uT*.004).r;n*=smoothstep(0.,vSz,vP.y);
  gl_FragColor=vec4(vC*vK*g*n*on*(1.-.75*uDawn)*(1.-uDark)*exp(-L*.0035),1.);}`;
const VCONE = /* glsl */`attribute vec4 aS;varying vec3 vN,vP,vO;varying float vBid;varying vec2 vU;varying vec4 vS;void main(){vN=normal;vO=vP=position;vBid=0.;vU=uv;vS=aS;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const FCONE = COMMON + /* glsl */`varying vec3 vN;varying vec2 vU;varying vec4 vS;
void main(){if(uTr>0.&&vP.z<-14.&&vP.z>uTrZ&&length(vec2(vP.x,vP.y-5.))<14.)discard;vec3 V=normalize(cameraPosition-vP);float e=pow(abs(dot(normalize(vN),V)),1.8);float n=.6+.8*nz(vec2(vP.x+vP.z,vP.y*.6)*.05+vec2(uT*.01,uT*.025)).r;
  gl_FragColor=vec4(vS.rgb*vS.w*e*n*vU.y*vU.y*uPower*(1.-uDawn)*(1.-uDark)*smoothstep(1.5,6.,length(vP-cameraPosition)),1.);}`;

/* ------------------------------------------- the slash: section caps, dust */
const VSEC = VCOMMON + /* glsl */`attribute vec4 aA,aB,aD;varying vec3 vN;varying vec4 vA,vB,vD;varying vec3 vE;
void main(){vec3 n=normal;vec3 p=place(position,aD.z,n);if(uUpper<.5&&aD.x<.5&&uCut<.1)p=vec3(0.,-9999.,0.);vN=n;vP=p;vA=aA;vB=aB;vD=aD;
  vec3 d=p-cameraPosition;vE=uUpper>.5&&aD.z>.5?transpose(mat3(uFall[int(aD.z+.5)-1]))*d:d;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
// Interior exposed by a cut: slabs, reinforcement, rooms with real parallax. aA = seed, shop height, floor height, lit; aB = x0,x1,z0,z1; aD.x = 1 for the bore.
const FSEC = COMMON + /* glsl */`varying vec3 vN;varying vec4 vA,vB,vD;varying vec3 vE;
void main(){float bore=vD.x;vec3 O=vO;if(bore>.5){if(uTr<=0.||O.z<uTrZ||O.z>-14.||O.x<vB.x||O.x>vB.y||O.z<vB.z||O.z>vB.w)discard;}
  vec3 d=normalize(vE);float s0=vA.y,f=vA.z;float k=floor((O.y-s0)/f);float y0=s0+k*f,yy=O.y-y0;if(O.y<s0){k=-1.;y0=0.;yy=O.y;f=s0;}
  const float rx=5.6,rz=4.8;vec2 o2=O.xz-vec2(vB.x,vB.z);vec2 rid=floor(o2/vec2(rx,rz));vec2 lp=o2-rid*vec2(rx,rz);float seed=vA.x;
  float slab=.42;float w=length(fwidth(O))+1e-4;vec3 c;float heat=uTr>0.&&bore>.5?0.:exp(-max(uCut-.12,0.)*4.5);
  float wall=min(min(lp.x,rx-lp.x),min(lp.y,rz-lp.y));float outer=min(min(O.x-vB.x,vB.y-O.x),min(O.z-vB.z,vB.w-O.z));
  bool solid=yy<slab||wall<.10||outer<.38;
  if(solid){vec4 q=nz(O.xz*.21+O.y*.13);vec3 al=vec3(.36,.33,.36)*(.55+.6*floor((q.r*.6+q.b*.4)*5.)/5.);vec2 rb=abs(fract(vec2((O.x+O.z)*2.6,yy*4.8))-.5);float bar=step(length(rb),.17)*step(yy,slab);al=mix(al,vec3(.35,.12,.05),bar*.9*step(w,.12));
    c=lit(al,normalize(vN),vP,1.,.2)*1.5+al*uAmbHi*.6;c+=vec3(2.6,.55,.20)*heat*(.35+.65*q.g)*(.5+bar);if(bore>.5)c+=vec3(.9,.25,2.2)*uTrGlow*(.35+.65*q.r)*.8;}
  else{float h=h21(rid+vec2(k*7.,seed*3.));float on=step(h,vA.w)*step(h21(rid+k)*.96,uPower)*(1.-.5*uDawn);if(bore<.5)on*=step(.13,h21(vec2(floor(uT*12.),h*99.)));
    vec3 lc=(h11(h*37.)<.6?vec3(1.,.66,.34):vec3(.72,.90,1.))*mix(.03,1.15,on)+uAmbHi*.6;vec3 p=vec3(lp.x,yy-slab,lp.y),dim=vec3(rx,f-slab,rz);d+=vec3(equal(d,vec3(0.)))*1e-4;vec3 e=max((dim-p)/d,-p/d);float t=min(e.x,min(e.y,e.z));vec3 q=p+d*t;
    if(t==e.y){if(d.y<0.){vec2 g=floor(q.xz/vec2(.9,1.1));float a=h21(g+rid*3.+k);c=lc*mix(vec3(.50,.40,.36),vec3(.34,.40,.50),h11(h*3.))*(.8+.2*step(.08,fract(q.x*1.6)));vec2 l=abs(fract(q.xz/vec2(.9,1.1))-.5);if(a>.70)c=mix(c,lc*mix(vec3(.12,.09,.12),pal(a*7.)*.5,.4),step(max(l.x,l.y),.36));}else{vec2 g=abs(fract(q.xz/vec2(1.4,2.))-.5);c=lc*(.5+2.2*on*step(g.x,.10)*step(g.y,.38));}}
    else{float u=t==e.x?q.z:q.x;c=lc*mix(vec3(.80,.72,.66),vec3(.55,.62,.75),h11(h*11.))*(.35+.45*q.y/dim.y);c=mix(c,lc*.10,step(abs(u-2.2),.45)*step(q.y,2.05));c=mix(c,lc*pal(h*5.)*.55,step(abs(u-3.6),.5)*step(abs(q.y-1.6),.35)*.7);}
    c*=exp(-t*.10);c+=vec3(2.,.35,.12)*heat*exp(-min(yy-slab,wall)*5.)*.5;if(bore>.5)c+=vec3(.7,.2,1.8)*uTrGlow*.25;}
  c+=line3(outer,.12)*(bore>.5?vec3(.9,.4,2.4)*uTrGlow:vec3(2.4,.7,.35)*heat);
  gl_FragColor=finish(c,vP);}`;
const VCHUNK = /* glsl */`attribute vec4 aP,aV,aR;uniform float uCut,uTr,uTrZ;varying vec3 vN,vP,vO;varying float vBid,vHot;
mat3 rot(vec3 a,float t){float c=cos(t),s=sin(t),o=1.-c;return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.z*a.x-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.z*a.x+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c);}
void main(){float tau=(uCut-aP.w)*7.5;vec3 a=normalize(aR.xyz-.5);float sz=aV.w;float vy=aV.y,y0=aP.y;float land=(vy+sqrt(vy*vy+2.*13.*max(y0-sz*.4,.1)))/13.;float tt=min(max(tau,0.),land);
  vec3 p=aP.xyz+vec3(aV.x,0.,aV.z)*tt;p.y=y0+vy*tt-6.5*tt*tt;float gone=tau<=0.?0.:1.;if(abs(p.x)<15.&&p.z>-19.&&tau>land)gone=0.;if(uTr>0.&&abs(p.x)<9.&&p.z>uTrZ&&p.z<-14.)gone=0.;
  mat3 m=rot(a,aR.w*(tt*3.+4.));vN=m*normal;vP=vO=p+m*(position*vec3(1.35,.20+.75*aR.x*aR.x,.55+.6*aR.y))*sz*gone;vBid=0.;vHot=exp(-tau*1.1);gl_Position=gone>0.?projectionMatrix*viewMatrix*vec4(vP,1.):vec4(2.,2.,2.,1.);}`;
const FCHUNK = COMMON + /* glsl */`varying vec3 vN;varying float vHot;void main(){vec3 N=normalize(vN);vec4 q=nz(vP.xz*.2);vec3 c=lit(vec3(.24,.22,.26)*(.7+.5*q.r),N,vP,1.,.3);c+=vec3(2.2,.4,.14)*vHot*pow(1.-abs(dot(N,normalize(cameraPosition-vP))),3.);gl_FragColor=finish(c,vP);}`;
const VDUST = /* glsl */`attribute vec4 aP,aV,aR;uniform float uCut,uT;varying vec2 vQ;varying float vA,vSeed;varying vec3 vP,vO,vR,vU;varying float vBid;
void main(){float u=(uCut-aP.w)/aV.w;float g=clamp(u,0.,1.);float e=1.-pow(1.-g,2.6);float s=aR.x*(.25+.95*e);vec3 p=aP.xyz+aV.xyz*e;p.x+=sin(uT*.15+aR.y*20.)*.6;p.y=max(p.y,s*.35);vSeed=aR.y;vBid=0.;
  vA=u<=0.?0.:smoothstep(0.,.06,g)*(1.-smoothstep(.45,1.,u*.9)*(1.-aR.w));vA*=1.-smoothstep(.82,1.,uCut)*(1.-aR.w*.5);
  float an=aR.z*6.28+e*(aR.y-.5)*1.4;vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xy;vR=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);vU=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vQ=position.xy;vO=vec3(an,0.,0.);p+=(vR*q.x+vU*q.y)*s;vP=p;vA*=smoothstep(2.,9.,length(cameraPosition-aP.xyz-aV.xyz*e)-s*.4);gl_Position=vA>.002?projectionMatrix*viewMatrix*vec4(p,1.):vec4(2.,2.,2.,1.);}`;
const FDUST = COMMON + /* glsl */`varying vec2 vQ;varying float vA,vSeed;varying vec3 vR,vU;
void main(){float r=length(vQ);float an=vO.x;vec2 q=vQ*.16+vec2(vSeed*7.,vSeed*3.);float n=nz(q).r*.62+nz(q*2.3).g*.38;float a=smoothstep(1.,.55,r+(n-.5)*1.5)*smoothstep(0.,1.6,vP.y+.2);if(a<.01)discard;
  vec2 w=mat2(cos(an),sin(an),-sin(an),cos(an))*vQ;float zz=sqrt(max(0.,1.-min(r*r,1.)));vec3 F=cross(vR,vU);vec3 N=normalize(vR*w.x+vU*w.y+F*(zz*.8+.15)+(vR*(nz(q*1.7+.3).r-.5)+vU*(n-.42))*2.6);
  float sh=smoothstep(.34,.42,n)*.4+smoothstep(.50,.56,n)*.35+.25;vec3 c=lit(vec3(.44,.39,.45),N,vP,sh,0.);c=mix(c,c*vec3(.62,.60,.92),1.-sh);c+=uAmbHi*.18+uKeyCol*.045*step(.35,dot(N,uKeyDir));gl_FragColor=finish(c,vP);gl_FragColor.a=a*vA*.94;}`;

/* --------------------------------------------------- the bore's trench */
const FTRENCH = COMMON + /* glsl */`varying vec3 vN;varying vec2 vU;varying vec4 vS;
void main(){if(uTr<=0.||vP.z<uTrZ)discard;vec3 N=normalize(vN),V=normalize(cameraPosition-vP);float d=-vP.y;vec4 q=nz(vec2(vP.z*.05,vP.x*.12)),q2=nz(vec2(vP.z*.012,d*.2));
  float dd=d+(q2.r-.5)*.5;vec3 al=dd<.18?vec3(.05,.05,.07):dd<.42?vec3(.22,.20,.22):dd<1.3?vec3(.15,.10,.09):dd<2.5?vec3(.10,.075,.09):vec3(.065,.06,.085);al*=.65+.6*floor((q.r*.6+q.g*.4)*6.)/6.;al*=1.-.5*smoothstep(.03,.0,abs(fract(dd*2.2+q.r*.6)-.5));
  al*=.22+.78*exp(-d*.75);vec3 c=lit(al,N,vP,.55+.45*smoothstep(4.,0.,d),.3)*.75;vec3 r=reflect(-V,normalize(N+vec3((q.r-.5)*.25,0.,(q.g-.5)*.25)));float F=.05+.75*pow(1.-sat(dot(N,V)),4.);float wet=smoothstep(3.1,3.9,d);c+=env(r)*F*(.25+1.1*wet);c*=mix(1.,.45,smoothstep(.6,3.,d)*(1.-wet));c*=1.+.35*N.x;c+=vec3(.20,.21,.27)*uAmbHi*6.*smoothstep(.10,.0,abs(d-.28));
  // glassy flow lines left by the heat, cooling from the rim downward
  float fl=smoothstep(.035,.0,abs(nz(vec2(vP.z*.02,vU.x*2.2)).r-.5));float rim=exp(-d*mix(1.7,3.4,uTrCool));c+=uTrGlow*(vec3(.55,.13,1.7)*rim*(.4+.8*q.r)+vec3(.8,.2,2.3)*fl*(.25+.75*rim)*.8+vec3(.05,.008,.16)*(1.-uTrCool));c+=uTrGlow*vec3(2.,1.3,3.2)*exp(-d*14.);
  float e=abs(vP.z-uTrZ);c+=vec3(1.4,.6,3.)*exp(-e*.14)*step(uTr,.5);gl_FragColor=finish(c,vP);}`;
// rain and ground water collecting in the trench once it has cooled
const FWATER = COMMON + /* glsl */`varying vec4 vR;uniform sampler2D uRef;uniform float uRainT,uRain;
void main(){float half_=sqrt(max(0.,81.-(vP.y-5.)*(vP.y-5.)));if(uTrCool<=0.||vP.z<uTrZ||abs(vP.x)>half_+.05)discard;vec3 V=normalize(cameraPosition-vP);
  vec2 w=(nz(vP.xz*vec2(.10,.05)+uT*.004).rg-.5)*.45+(nz(vP.xz*vec2(.9,.6)-uT*.02).rg-.5)*.25;vec2 uv=vR.xy/vR.w+w*vec2(.05,.09);vec3 r=vec3(0.);for(int i=0;i<5;i++)r+=min(textureLod(uRef,uv+vec2(0.,(float(i)-2.)*.012),1.5).rgb,vec3(6.));r/=5.;
  float F=mix(.30,.95,pow(1.-sat(V.y),2.));vec3 c=vec3(.006,.010,.022)+r*F;c+=uAmbHi*.8*smoothstep(.30,.0,half_-abs(vP.x));c+=uTrGlow*vec3(.35,.08,.9);gl_FragColor=finish(c,vP);}`;

/* ================================================================ layout */
// The plane of the slash: high on the left, falling to the right and toward the crossing.
const CUT_N = (() => { const v = [.28, 1, .81], l = hypot(...v); return v.map(c => c / l); })(), CUT_AT = [0, 32, -38], CUT_D = CUT_N[0] * CUT_AT[0] + CUT_N[1] * CUT_AT[1] + CUT_N[2] * CUT_AT[2];
const cutY = (x, z) => (CUT_D - CUT_N[0] * x - CUT_N[2] * z) / CUT_N[1];
const TINTS = [[.20, .19, .25], [.26, .22, .24], [.15, .17, .25], [.30, .26, .27], [.17, .15, .22], [.23, .25, .31], [.28, .20, .19], [.13, .15, .21], [.33, .31, .35]];

function buildSet(atlas, quality) {
  const R = mulberry(20181031), pick = a => a[floor(R() * a.length)], rr = (a, b) => a + (b - a) * R();
  const still = new Builder(), cuttable = new Builder(); let G = still;
  const mkSign = () => ({ P: [], N: [], U: [], S: [], I: [], n: 0 }), SS = mkSign(), SC = mkSign(), screens = mkSign(), glows = [], cones = mkSign(), caps = { P: [], N: [], A: [], B: [], D: [], I: [], n: 0 }, cutInfo = [], lots = [];
  let bid = 0;
  const setBid = b => { bid = b; G = b ? cuttable : still; G.bid = b; };
  const push = (o, a, b, c, d, n, uv, s) => { const i = o.n; o.P.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { o.N.push(...n); o.S.push(...s); } o.U.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); o.I.push(i, i + 1, i + 2, i, i + 2, i + 3); o.n += 4; };
  // vertical textured panel centred at (x,y,z), facing n (horizontal)
  const panel = (o, x, y, z, w, h, n, uv, s, lean = 0) => { const T = [n[1], 0, -n[0]], X = w / 2, Y = h / 2, p = (a, b) => [x + T[0] * a * X + n[0] * lean * b, y + b * Y, z + T[2] * a * X + n[1] * lean * b]; push(o, p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), [n[0], 0, n[1]], uv, s); };
  const glow = (x, y, z, s, c, k, sx = 1, power = 1) => glows.push({ p: [x, y, z, s], c: [...c, k], x: [power ? 1 + glows.length % 97 : -1, bid ? 1 : 0, sx] });
  let dH = 3, dV = 5, dQ = 0, dB = 0; const nextH = () => atlas.H[(dH += 7) % 16], nextV = () => (dV += 11) % 32, nextQ = () => atlas.Q[(dQ += 3) % 8], nextB = () => (dB += 1) % 3; // dealt in turn, so neighbours never repeat
  const NEON = [[1, .12, .42], [.1, .72, 1], [1, .5, .12], [.55, .2, 1], [1, .22, .14], [.12, 1, .65]];
  const sign = (x, y, z, w, h, n, r, k = 1, side = 0) => panel(bid ? SC : SS, x, y, z, w, h, n, [r.u0, r.v0, r.u1, r.v1], [r.k * k, R() * 100, side, bid]);
  const screen = (e, u, y, w, h, id, out = .4) => { const p = e.at(u, out), T = e.T; panel(screens, p[0], y + h / 2, p[1], w, h, e.n, [0, 0, w, h], [id, h / w, w, bid]); G.mat([.03, .03, .045], 0, 0, .5); const q = e.at(u, out / 2 - .02); G.box(q[0], y + h / 2, q[1], w + .7, h + .7, out - .02, T[0], T[1], 0); for (const s of [-1, 1]) { G.mat([.10, .10, .14], 0, 0, .5); const m = e.at(u + s * (w / 2 + .24), out / 2 + .1); G.box(m[0], y + h / 2, m[1], .3, h + 1, out + .1, T[0], T[1], 0); } const g = e.at(u, 1.5); glow(g[0], y + h / 2, g[1], max(w, h) * .95, [.55, .38, .9], .10); };

  /* one building. o: style, side style, tint, bay, fh, shop, lit, fronts [[nx,nz]], bid, detail, signs */
  function building(poly, H, o) {
    const style = o.style, fh = o.fh ?? 3.5, shop = o.shop ?? 4.6, det = o.detail ?? 1, tint = o.tint ?? pick(TINTS), lit = o.lit ?? rr(.32, .62), E = edges(poly), seed = round(R() * 900) / 10, y0 = o.y0 ?? 0;
    H = shop + max(1, round((H - shop - 1.1) / fh)) * fh + 1.1; setBid(o.bid ?? 0);
    const isF = e => !o.fronts || o.fronts.some(n => n[0] * e.n[0] + n[1] * e.n[1] > .6);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of poly) { x0 = min(x0, p[0]); x1 = max(x1, p[0]); z0 = min(z0, p[1]); z1 = max(z1, p[1]); }
    E.forEach((e, i) => {
      const f = isF(e), st = f ? style : o.side ?? 8, bay = f ? o.bay ?? 3.2 : 3.6, nb = max(1, round(e.len / bay)), b = e.len / nb;
      G.a = [st, seed + (f ? 0 : i * 3.3), b, fh]; G.c = [...tint, f ? shop : .01]; G.d = [H, f ? lit : lit * .5, 0, f ? .25 : .12];
      G.quad([e.b[0], y0, e.b[1]], [e.a[0], y0, e.a[1]], [e.a[0], H, e.a[1]], [e.b[0], H, e.b[1]], [e.n[0], 0, e.n[1]], 0, y0, e.len, H);
      if (!det) return; still.fine = 1;
      const T = e.T, ebox = (u0, u1, y, h, o0, o1) => { const p = e.at((u0 + u1) / 2, (o0 + o1) / 2); G.box(p[0], y + h / 2, p[1], u1 - u0, h, o1 - o0, T[0], T[1], 2); }, L = e.len, tone = k => tint.map(v => v * k);
      G.mat(tone(1.15), 0, 0, .5); { const p = e.at(L / 2, -.12); G.box(p[0], H + .35, p[1], L + .1, .9, .34, T[0], T[1], 1); }
      if (f) {
        G.mat(tone(1.35), 0, 0, .6); ebox(-.05, L + .05, H - .5, .35, 0, .3); ebox(-.05, L + .05, shop - .16, .26, 0, .38);
        if (det > 1 || L > 3) {
          const n = round((H - shop - 1.1) / fh);
          if (style === 2) for (let k = 0; k < n; k++) { const y = shop + k * fh; G.mat(tone(1.2), 0, 0, .4); ebox(.1, L - .1, y - .12, .2, 0, 1.15); G.mat(k % 2 ? [.16, .19, .26] : [.24, .21, .25], 0, 0, .5); ebox(.1, L - .1, y + .1, .95, 1.06, 1.13); G.mat([.5, .5, .56], 0, 0, .8); ebox(.05, L - .05, y + 1.08, .07, 1.02, 1.17); for (let j = 0; j <= nb; j += 1) { G.mat(tone(.9)); ebox(clamp(j * b - .06, 0, L - .12), clamp(j * b + .06, .12, L), y, fh, 0, 1.1); } }
          else if (style === 1 || style === 4) { for (let k = 0; k <= n; k++) { G.mat(tone(1.25), 0, 0, .5); ebox(0, L, shop + k * fh - .14, .22, 0, .22); } if (style === 1 && det > 1) for (let j = 0; j <= nb; j++) { G.mat(tone(1.1), 0, 0, .4); ebox(max(0, j * b - .16), min(L, j * b + .16), shop, H - shop - .4, 0, .3); } }
          else if (style === 3) { for (let j = 0; j <= nb; j += 2) { G.mat([.22, .25, .34], 0, 0, .9); ebox(max(0, j * b - .06), min(L, j * b + .06), shop, H - shop - .5, 0, .22); } for (let k = 3; k < n; k += 6) { G.mat(tone(1.3), 0, 0, .5); ebox(-.1, L + .1, shop + k * fh, .5, 0, .35); } }
          else if (style === 5) for (let j = 0; j <= nb; j++) { G.mat(tone(1.1), 0, 0, .5); ebox(max(0, j * b - .2), min(L, j * b - .09), shop + .2, H - shop - 1, 0, .55); }
          else if (style === 6) for (let k = 1; k < n; k += 1) { G.mat(tone(1.3), 0, 0, .4); ebox(0, L, shop + k * fh - .1, .16, 0, .14); }
          // air conditioners and pipes on the old ones
          if (style === 6 || style === 2 || style === 4 && R() < .5) { for (let k = 0; k < n; k++) for (let j = 0; j < nb; j++) if (R() < .3) { const y = shop + k * fh + .15, u = j * b + rr(.5, max(.6, b - 1)), oo = style === 2 ? .35 : .28; G.mat([.42, .43, .48], 0, 0, .3); ebox(u, u + .8, y + (style === 2 ? 0 : .05), .58, oo, oo + .32); G.mat([.05, .05, .07]); ebox(u + .1, u + .55, y + .12, .38, oo + .3, oo + .34); }
            G.mat([.20, .20, .24], 0, 0, .6); const u = R() < .5 ? .25 : L - .4; ebox(u, u + .13, 3, H - 3.4, .02, .17); }
          // shop canopy
          if (det > 1 && L > 4) { const su = b > 2.6 ? b * 2 : b * 3; for (let u = 0; u < L - 1; u += su) { const w = min(su, L - u), k = R(); if (k < .55) { const c = pick([[.5, .06, .08], [.05, .2, .42], [.45, .3, .05], [.08, .3, .2], [.35, .33, .36]]); const a = e.at(u + .1, .05), q = e.at(u + w - .1, .05), a2 = e.at(u + .1, 1.35), q2 = e.at(u + w - .1, 1.35), nn = [e.n[0] * .4, .91, e.n[1] * .4]; for (let s = 0; s < 6; s++) { G.mat(s % 2 && k < .3 ? [.62, .6, .62] : c, 0, 0, .8); const l = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)], A = l(a2, q2, s / 6), B = l(a2, q2, (s + 1) / 6), C = l(a, q, (s + 1) / 6), D = l(a, q, s / 6); G.quad([A[0], 2.95, A[1]], [B[0], 2.95, B[1]], [C[0], 3.5, C[1]], [D[0], 3.5, D[1]], nn); G.quad([A[0], 2.7, A[1]], [B[0], 2.7, B[1]], [B[0], 2.95, B[1]], [A[0], 2.95, A[1]], [e.n[0], 0, e.n[1]]); G.quad([D[0], 3.48, D[1]], [C[0], 3.48, C[1]], [B[0], 2.93, B[1]], [A[0], 2.93, A[1]], [0, -1, 0]); } }
              if (R() < .9) { const p = e.at(u + w / 2, .30), sw = min(w - .4, 5.2); sign(p[0], 3.98, p[1], sw, sw > 3.6 ? 1 : .8, e.n, nextH()); G.mat([.05, .05, .07], 0, 0, .4); ebox(u + w / 2 - sw / 2 - .06, u + w / 2 + sw / 2 + .06, 3.44, 1.1, 0, .28); const q = e.at(u + w / 2, .8); glow(q[0], 3.6, q[1], 3, pick(NEON), .07, 1.5); } } }
        }
        if (o.signs !== 0 && L > 3 && !(o.clear && o.clear.some(n => n[0] * e.n[0] + n[1] * e.n[1] > .97))) bladeSigns(e, H, shop, o.signs ?? 1);
      }
    });
    still.fine = 0; // roof
    G.mat(tint.map(v => v * .8), 10, 0, .3); G.fan([...poly].reverse().map(p => [p[0], H - .02, p[1]]), [0, 1, 0]);
    still.fine = 1; if (det) roof(poly, x0, x1, z0, z1, H, tint, o); still.fine = 0;
    if (bid) sectionCap(poly, H, shop, fh, [x0, x1, z0, z1], seed);
    if (o.bore) boreCap([x0, x1, z0, z1], shop, fh, seed);
    lots.push([x0, x1, z0, z1]); const r = { E, H, box: [x0, x1, z0, z1], poly }; if (bid) cutInfo.push({ bid, H, poly, box: r.box }); return r;
  }
  function bladeSigns(e, H, shop, k) {
    const L = e.len, T = e.T, blade = (u, y, w, h, r, kk = 1) => { const p = e.at(u, .35 + w / 2), out = [T[0], T[1]]; G.mat([.05, .045, .07], 0, 0, .5); G.box(p[0], y, p[1], w + .12, h + .12, .26, e.n[0], e.n[1], 0); for (const s of [1, -1]) sign(p[0] + out[0] * s * .14, y, p[1] + out[1] * s * .14, w, h, [out[0] * s, out[1] * s], r, kk); for (const yy of [y - h * .35, y + h * .35]) { const a = e.at(u, 0), b = e.at(u, .4); G.mat([.2, .2, .25]); G.beam([a[0], yy, a[1]], [b[0], yy, b[1]], .09); } };
    const spots = [.25, L - .25]; for (const u of spots) { if (R() > .72 * k) continue;
      if (R() < .55) { const h = min(rr(5, 10), (H - shop) * .7), w = h / 4, y = shop + 1 + h / 2 + R() * max(0, min(14, H - shop - h - 3)), i = nextV(); blade(u, y, w, h, atlas.V[i]); const p = e.at(u, 1 + w / 2); glow(p[0], y, p[1], h * .75, NEON[i % 6], .09); }
      else { let y = shop + .9; const n = min(8, floor((H - shop - 3) / 1.25)); for (let j = 0; j < n; j++) { blade(u, y, 1.25, 1.08, nextQ(), .9); y += 1.24; } const p = e.at(u, 1.5); glow(p[0], shop + 5, p[1], 6, NEON[floor(R() * 6)], .06); } }
    // flat billboard on the wall
    if (L > 9 && R() < .55 * k && H > 20) { const w = min(L * .62, 10), h = w / 2, y = shop + rr(3, max(3.5, min(16, H - shop - h - 4))) + h / 2, u = L / 2, p = e.at(u, .62), r = atlas.B[nextB()]; G.mat([.06, .06, .09], 0, 0, .4); const q = e.at(u, .3); G.box(q[0], y, q[1], w + .4, h + .4, .58, T[0], T[1], 2); sign(p[0], y, p[1], w, h, e.n, r); const g = e.at(u, 1.6); glow(g[0], y, g[1], w * .8, [.9, .6, .7], .06, 1.4); }
  }
  function roof(poly, x0, x1, z0, z1, H, tint, o) {
    const w = x1 - x0, d = z1 - z0, inside = (x, z, m = 1) => edges(poly).every(e => (x - e.mid[0]) * e.n[0] + (z - e.mid[1]) * e.n[1] < -m), spot = m => { for (let i = 0; i < 12; i++) { const x = rr(x0, x1), z = rr(z0, z1); if (inside(x, z, m)) return [x, z]; } return null; }; let s;
    if ((s = spot(3)) && w > 7) { G.mat(tint.map(v => v * 1.05), 0, 0, .3); G.box(s[0], H + 1.5, s[1], 4.4, 3, 3.6); G.mat([.9, .6, .3], 13, .8); G.box(s[0] + .8, H + 1.1, s[1] + 1.81, .8, 1.9, .05, 1, 0, 0); if (R() < .6) { G.mat([.35, .34, .4], 0, 0, .4); for (const a of [-1, 1]) for (const b of [-1, 1]) G.beam([s[0] + a, H + 3, s[1] + b], [s[0] + a, H + 4.4, s[1] + b], .14); G.cyl(s[0], H + 4.4, s[1], 1.5, 1.5, 2.2, 12); } }
    const nac = floor(rr(2, 6)); if ((s = spot(3.4))) for (let i = 0; i < nac; i++) { const x = s[0] + (i % 3) * 1.7 - 1.7, z = s[1] + floor(i / 3) * 1.7; if (!inside(x, z, .8)) continue; G.mat([.40, .41, .46], 0, 0, .3); G.box(x, H + .75, z, 1.35, 1.4, 1.1); G.mat([.04, .04, .06]); G.cyl(x, H + 1.46, z, .42, .42, .06, 10); }
    if ((s = spot(2)) && R() < .75) { const h = rr(5, 12) * (H > 50 ? 1.6 : 1); G.mat([.28, .28, .33], 0, 0, .5); G.beam([s[0], H, s[1]], [s[0], H + h, s[1]], .13); for (let i = 0; i < 4; i++) G.beam([s[0] - .8 + i * .1, H + h * .6 + i * .5, s[1]], [s[0] + .8 - i * .1, H + h * .6 + i * .5, s[1]], .06); if (H > 32) { G.mat([1, .08, .05], 14, 5, 0, R()); G.box(s[0], H + h + .12, s[1], .3, .3, .3); glow(s[0], H + h, s[1], 2.2, [1, .1, .06], .35); } }
    if (o.rail !== 0) { G.mat([.35, .36, .42], 0, 0, .6); for (const e of edges(poly)) { const a = e.at(.2, -.5), b = e.at(e.len - .2, -.5); for (const y of [1.3, 1.75]) G.beam([a[0], H + y, a[1]], [b[0], H + y, b[1]], .05); for (let u = .2; u < e.len; u += 2.4) { const p = e.at(u, -.5); G.beam([p[0], H + .8, p[1]], [p[0], H + 1.75, p[1]], .05); } } }
    still.fine = 0; if (o.roofBoard) { const e = edges(poly).find(e => e.n[0] * o.roofBoard[0] + e.n[1] * o.roofBoard[1] > .9); if (e) { const bw = min(e.len * .86, 13), bh = bw / 2, y = H + 2 + bh / 2, p = e.at(e.len / 2, -.9), T = e.T; sign(p[0] + e.n[0] * .2, y, p[1] + e.n[1] * .2, bw, bh, e.n, atlas.B[o.boardId ?? nextB()], 1.15); G.mat([.05, .05, .08], 0, 0, .3); G.box(p[0], y, p[1], bw + .3, bh + .3, .3, T[0], T[1], 0); G.mat([.24, .24, .30], 0, 0, .5); for (let i = 0; i <= 5; i++) { const u = e.len / 2 - bw / 2 + bw * i / 5, a = e.at(u, -1.1), b = e.at(u, -3.6); G.beam([a[0], H, a[1]], [a[0], y + bh / 2, a[1]], .18); G.beam([a[0], y + bh * .3, a[1]], [b[0], H, b[1]], .14); if (i < 5) { const c = e.at(u + bw / 5, -1.1); G.beam([a[0], H + 2, a[1]], [c[0], H + 2 + bh, c[1]], .09); G.beam([c[0], H + 2, c[1]], [a[0], H + 2 + bh, a[1]], .09); } } for (let i = 0; i < 4; i++) { const u = e.len / 2 - bw / 2 + bw * (i + .5) / 4, a = e.at(u, -.6), b = e.at(u, .7); G.mat([.24, .24, .3]); G.beam([a[0], H + 1.6, a[1]], [b[0], H + 1.5, b[1]], .08); G.mat([1, .92, .8], 13, 3); G.box(b[0], H + 1.6, b[1], .5, .12, .24, T[0], T[1], 0); } glow(p[0] + e.n[0] * 2, y, p[1] + e.n[1] * 2, bw * .7, [.9, .6, .8], .10, 1.4); } }
  }
  // section of a convex tower by the slash plane, drawn on both halves
  function sectionCap(poly, H, shop, fh, box, seed) {
    const hx = -CUT_N[0] / CUT_N[1], hz = -CUT_N[2] / CUT_N[1], y0 = cutY(0, 0); // y = y0 + hx x + hz z
    let q = clip(poly, hx, hz, H - y0); q = clip(q, -hx, -hz, y0 - .05); if (q.length < 3) return;
    for (const s of [1, -1]) { const i = caps.n, pts = s > 0 ? [...q].reverse() : q; for (const p of pts) { caps.P.push(p[0], cutY(p[0], p[1]), p[1]); caps.N.push(...CUT_N.map(v => v * s)); caps.A.push(seed, shop, fh, .82); caps.B.push(...box); caps.D.push(0, s, bid, 0); caps.n++; } for (let k = 2; k < pts.length; k++) caps.I.push(i, i + k - 1, i + k); }
  }
  // the cylinder wall where the bore passes through a building
  function boreCap(box, shop, fh, seed) {
    const zA = max(box[2], -600), zB = min(box[3], -14), nz = max(1, floor((zB - zA) / 6)), na = 40, base = caps.n;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= na; i++) { const a = -.6 + (PI + 1.2) * i / na; caps.P.push(cos(a) * 9, 5 + sin(a) * 9, lerp(zA, zB, j / nz)); caps.N.push(-cos(a), -sin(a), 0); caps.A.push(seed, shop, fh, .7); caps.B.push(...box); caps.D.push(1, 1, 0, 0); caps.n++; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < na; i++) { const p = base + j * (na + 1) + i; caps.I.push(p, p + 1, p + na + 2, p, p + na + 2, p + na + 1); }
  }

  /* ---- hero buildings around the crossing ---- */
  const N_ = [0, 1], S_ = [0, -1], E_ = [1, 0], W_ = [-1, 0]; // outward normals: N_ faces +z
  const A0 = [-33, -17], aN = [.835, -.55], aD0 = A0[0] * aN[0] + A0[1] * aN[1], rightOf = p => clip(p, -aN[0], -aN[1], -(aD0 + 4.6)), leftOf = p => clip(p, aN[0], aN[1], aD0 - 4.6);
  let b;
  { // the wedge between the avenue and the back alley: rounded nose, big screen
    let p = rightOf(rect(-60, -17, -46, -18)); for (const [a, k] of [[22, .9], [45, 1.9], [68, .9]]) { const n = [sin(a * PI / 180), cos(a * PI / 180)]; p = clip(p, ...n, -17 * n[0] - 18 * n[1] - k * 1.2); }
    b = building(p, 47, { style: 5, side: 4, tint: [.17, .16, .23], fh: 3.7, bay: 2.1, shop: 5.4, fronts: [N_, E_, [.7, .7]], bid: 1, detail: 2, signs: .5, clear: [N_, E_, [.707, .707]], roofBoard: E_, boardId: 1 });
    const e = b.E.find(e => e.n[1] > .99), w = min(e.len - .6, 9.4); screen(e, e.len / 2, 9.5, w, w * 1.45, 0, .5); screen(e, e.len / 2, 6.1, w, 1.6, 10, .5);
    const f = b.E.find(e => e.n[0] > .99); screen(f, f.len * .55, 8, 13, 7.5, 5, .5); }
  { let p = clip(rect(17, 43, -46, -18), -.7071, .7071, (-17 - 18) * .7071 - 6); // right corner, chamfered toward the crossing
    b = building(p, 40, { style: 3, side: 1, tint: [.13, .15, .22], fh: 3.8, bay: 1.7, shop: 5.2, fronts: [N_, W_, [-.7, .7]], bid: 6, detail: 2, signs: .6, clear: [[-.7071, .7071]], roofBoard: [-.7071, .7071], boardId: 2, lit: .5 });
    const e = b.E.find(e => abs(e.n[0] + e.n[1]) < .02 && e.n[1] > .5); screen(e, e.len / 2, 7.4, 11, 15.5, 1, .55); }
  b = building(leftOf(rect(-60, -30, -44, -17.5)), 47, { style: 1, side: 6, tint: [.27, .22, .25], fh: 3.4, bay: 3.1, shop: 5, fronts: [N_, [aN[0], aN[1]]], bid: 11, detail: 2, signs: 1, clear: [N_] });
  { const e = b.E.find(e => e.n[1] > .99); screen(e, e.len * .30, 7, 7, 19, 2, .6); }
  { let p = clip(rect(-42, -17.5, 17.5, 42), .7071, -.7071, (-17.5 - 17.5) * .7071 - 5.5); b = building(p, 44, { style: 4, side: 1, tint: [.22, .24, .32], fh: 3.6, shop: 5, fronts: [S_, E_, [.7, -.7]], detail: 2, signs: .9, clear: [[.7071, -.7071]] }); const e = b.E.find(e => e.n[0] > .6 && e.n[1] < -.6); screen(e, e.len / 2, 7.5, 10.4, 12.5, 3, .55); }
  { b = building(rect(18, 58, 18, 40), 30, { style: 5, side: 4, tint: [.17, .16, .23], fh: 3.9, bay: 2.4, shop: 5.6, fronts: [S_, W_], detail: 2, signs: .9, clear: [S_], roofBoard: S_, boardId: 0 }); const e = b.E.find(e => e.n[1] < -.99); screen(e, e.len * .72, 8, 17, 9.5, 4, .55); screen(e, e.len * .5, 5.9, 30, 1.6, 11, .55); }

  /* ---- rows along the streets ---- */
  const STY = [1, 2, 4, 6, 3, 6, 1, 2, 5];
  // axis 'z': fronts face +-x; from/to run away from the crossing
  function row(axis, side, from, to, front, o = {}) {
    let u = from; const dir = to > from ? 1 : -1; let i = 0;
    while ((to - u) * dir > 6) {
      let w = rr(o.w0 ?? 8, o.w1 ?? 17); if ((to - u) * dir - w < 7) w = (to - u) * dir; const a = u, c = u + dir * w, fr = front(u) + rr(0, o.jit ?? .8), dep = rr(15, 24), lo = min(a, c) + .35, hi = max(a, c) - .35;
      const r = axis === 'z' ? (side > 0 ? rect(fr, fr + dep, lo, hi) : rect(-fr - dep, -fr, lo, hi)) : (side > 0 ? rect(lo, hi, fr, fr + dep) : rect(lo, hi, -fr - dep, -fr));
      const n = axis === 'z' ? [-side, 0] : [0, -side], st = pick(STY), poly = o.cut2 ? o.cut2(r) : r, near = abs((a + c) / 2) < (o.near ?? 90);
      if (poly.length > 2) { const H = o.H ? o.H(i, u) : rr(18, 52), B = o.bid ? o.bid(i) : 0;
        building(poly, H, { style: st, side: st === 3 || H > 44 || o.both ? st : 8, fh: st === 2 ? 3 : rr(3.2, 3.8), bay: st === 3 ? 1.7 : st === 2 ? 3.6 : rr(2.5, 3.4), shop: rr(4.4, 5.2), fronts: [n], detail: near ? 2 : 1, signs: near ? 1.15 : .9, bid: B, bore: o.bore, roofBoard: R() < .3 ? n : null });
        if (near && w > 7 && R() < .4) stairs(axis, side, fr, dir > 0 ? lo : hi, H, B); }
      u = c; i++;
    }
  }
  // steel escape stair climbing the front corner of a building
  function stairs(axis, side, fr, at, H, B) { still.fine = 1; stairs_(axis, side, fr, at, H, B); still.fine = 0; }
  function stairs_(axis, side, fr, at, H, B) {
    setBid(B); const n = min(9, floor((H - 5) / 3.4)), P = (o, u) => axis === 'z' ? [side * (fr - o), at + u] : [at + u, side * (fr - o)], s = at < 0 ? 1 : -1, V = (o, y, u) => { const p = P(o, u * s + s * 1.2); return [p[0], y, p[1]]; };
    G.mat([.26, .25, .31], 0, 0, .5); for (let k = 0; k < n; k++) { const y = 4.9 + k * 3.4, a = k % 2; G.beam(V(.75, y, a ? 3 : 0), V(.75, y + 3.4, a ? 0 : 3), .95, .12); for (const oo of [.28, 1.22]) { G.beam(V(oo, y + 1, a ? 3 : 0), V(oo, y + 4.4, a ? 0 : 3), .05); } G.beam(V(.75, y, -1), V(.75, y, 0), 1.05, .1); G.beam(V(.75, y, 3), V(.75, y, 4), 1.05, .1); for (const u of [-1, 0, 3, 4]) G.beam(V(1.25, y, u), V(1.25, y + 1, u), .05); G.beam(V(1.25, y + 1, -1), V(1.25, y + 1, 0), .05); G.beam(V(1.25, y + 1, 3), V(1.25, y + 1, 4), .05); if (k % 2) { G.mat([.75, 1, .85], 13, 1.6); const p = V(.3, y + 2.6, 3.4); G.box(p[0], p[1], p[2], .3, .12, .3, 1, 0, 0); G.mat([.26, .25, .31], 0, 0, .5); } } for (const u of [-1, 4]) G.beam(V(1.25, 0, u), V(1.25, 4.9 + n * 3.4, u), .12);
  }
  // main avenue, away from the camera: the ones the slash takes, then past the railway
  row('z', -1, -47, -76, () => 16, { bid: i => 2 + min(i, 2), H: i => [64, 60, 80][min(i, 2)], w0: 9, w1: 11, both: 1 });
  row('z', 1, -47, -76, () => 16, { bid: i => 7 + min(i, 2), H: i => [54, 62, 70][min(i, 2)], w0: 9, w1: 11, both: 1 });
  row('z', -1, -91, -188, u => 7.6 + 1.2 * smooth(-170, -95, u), { bore: 1, H: i => [30, 44, 24, 52, 36, 48, 40][i % 7], jit: 1, near: 125, both: 1 });
  row('z', 1, -91, -188, u => 7.9 + 1.1 * smooth(-170, -95, u), { bore: 1, H: i => [38, 26, 48, 33, 56, 40, 50][i % 7], jit: 1, near: 125, both: 1 });
  setBid(0); { const bb = (x, y, w, h, r, k) => { sign(x, y, -91.0, w, h, N_, r, k); G.mat([.05, .05, .07], 0, 0, .4); G.box(x, y, -91.2, w + .5, h + .5, .3, 1, 0, 2); glow(x, y, -89.5, w * .8, [.8, .5, .8], .07); }; bb(-16.5, 19, 12, 6, atlas.B[2], 1); bb(13, 18.5, 3.2, 12.8, atlas.V[14], 1.1); bb(19.4, 15.6, 6.5, 1.625, atlas.H[13], 1.1); bb(19.4, 17.6, 6.5, 1.625, atlas.H[0], 1.1); }
  b = building(rect(-30, 26, -222, -196), 44, { style: 3, side: 3, tint: [.14, .16, .24], fh: 3.8, bay: 2, shop: 6, fronts: [N_], detail: 1, signs: 0, bore: 1, roofBoard: N_, boardId: 0 }); building(rect(-12, 12, -219, -200), 64, { style: 1, side: 1, tint: [.18, .18, .26], y0: 40, fronts: [N_], detail: 1, signs: 0, shop: .1 });
  // cross street
  row('x', -1, -61, -170, () => 17.2, { H: () => rr(20, 48) }); row('x', 1, -43, -170, () => 17.2, { H: () => rr(18, 46) });
  row('x', -1, 44, 170, () => 17.2, { H: () => rr(20, 50) }); row('x', 1, 59, 170, () => 17.2, { H: () => rr(18, 44) });
  building(rect(-205, -178, -20, 20), 46, { style: 4, side: 4, fronts: [E_], signs: 0 }); building(rect(178, 205, -20, 20), 54, { style: 3, side: 3, bay: 2, fronts: [W_], signs: 0 });
  // behind the camera
  row('z', -1, 43, 165, () => 16.2, { H: () => rr(22, 50) }); row('z', 1, 41, 165, () => 16.2, { H: () => rr(22, 50) }); building(rect(-26, 28, 176, 200), 48, { style: 1, side: 1, fronts: [S_], signs: 0 });
  // the back alley
  { const dirA = [-.55, -.835], along = (s, o) => [A0[0] + dirA[0] * s + aN[0] * o, A0[1] + dirA[1] * s + aN[1] * o]; let s = 33; for (const sd of [1, -1]) { s = sd > 0 ? 38 : 33; while (s < 95) { const w = rr(8, 13), q = [along(s, sd * 4.6), along(s + w, sd * 4.6), along(s + w, sd * 18), along(s, sd * 18)], p = sd > 0 ? q : q.reverse(); if (p.every(c => c[0] < -40 && !(c[1] < -74 && c[1] > -92))) { const area = edges(p); const ok = area[0].n[0] * (p[0][0] - along(s + w / 2, sd * 11)[0]) + area[0].n[1] * (p[0][1] - along(s + w / 2, sd * 11)[1]) > 0; building(ok ? p : p.reverse(), rr(14, 30), { style: pick([6, 2, 6, 1]), side: 8, fronts: [[-sd * aN[0], -sd * aN[1]]], detail: 1, signs: 1.3 }); } s += w + .6; } } setBid(0);
    // lantern strings across it
    for (let k = 0; k < 7; k++) { const a = along(5 + k * 4.6, -4.4), c = along(5 + k * 4.6, 4.4), y = 6.4; let pv = null; for (let i = 0; i <= 8; i++) { const u = i / 8, x = lerp(a[0], c[0], u), z = lerp(a[1], c[1], u), yy = y - 1.1 * 4 * u * (1 - u); G.mat([.05, .05, .07]); if (pv) G.beam(pv, [x, yy, z], .03); pv = [x, yy, z]; if (i && i < 8) { G.mat(i % 2 ? [1, .34, .06] : [1, .12, .08], 13, 2.1); G.cyl(x, yy - .52, z, .13, .2, .2, 8, false); G.cyl(x, yy - .32, z, .2, .13, .2, 8); } } const m = along(5 + k * 4.6, 0); glow(m[0], 5.4, m[1], 3.4, [1, .36, .1], .10, 1.5); }
  }
  /* ---- deeper blocks and skyline ---- */
  const free = r => lots.every(l => r[1] < l[0] - 1 || r[0] > l[1] + 1 || r[3] < l[2] - 1 || r[2] > l[3] + 1);
  setBid(0); for (let gx = -190; gx < 190; gx += 27) for (let gz = -190; gz < 200; gz += 27) { const w = rr(15, 24), d = rr(15, 24), x = gx + rr(0, 4), z = gz + rr(0, 4), r = [x, x + w, z, z + d]; if (r[1] > -36 && r[0] < 36 || r[3] > -40 && r[2] < 40 || r[3] > -92 && r[2] < -74) continue; const al = (x + w / 2 - A0[0]) * aN[0] + (z + d / 2 - A0[1]) * aN[1]; if (abs(al) < 32 && x < -40 && z < -40 && z > -110) continue; if (!free(r)) continue; const st = pick([1, 3, 4, 7, 3]), H = rr(38, 105) * (R() < .2 ? 1.25 : 1); building(rect(...r), H, { style: st, side: st, bay: st === 3 ? 2 : 3.2, shop: .1, detail: 0, lit: rr(.25, .5) }); if (H > 60) { const s = [x + w / 2, z + d / 2]; G.mat([.2, .2, .26]); G.box(s[0], H + 2, s[1], w * .5, 5, d * .5); G.beam([s[0], H, s[1]], [s[0], H + 16, s[1]], .4); G.mat([1, .07, .04], 14, 5, 0, R()); for (const q of [[x + .5, z + .5], [x + w - .5, z + d - .5]]) { G.box(q[0], H + .5, q[1], .7, .7, .7); glow(q[0], H + .6, q[1], 3, [1, .08, .05], .3); } } }
  for (let i = 0; i < 330; i++) { const ring = i % 3, a = R() * TAU, d = [235, 350, 520][ring] + rr(-28, 60), w = rr(16, 40), dd = rr(16, 40), x = cos(a) * d, z = sin(a) * d, H = rr(35, [95, 130, 190][ring]) * (R() < .1 ? 1.35 : 1); if (abs(x) < 14 && z < 0 && R() < .5) continue; const p = rect(x - w / 2, x + w / 2, z - dd / 2, z + dd / 2), sd = R() * 90, c = pick(TINTS); for (const e of edges(p)) { if (e.n[0] * -x + e.n[1] * -z < 0) continue; const b = e.len / max(1, round(e.len / 3.6)); G.a = [7, sd, b, 3.8]; G.c = [...c, .05]; G.d = [H + 2, rr(.2, .42), 0, .1]; G.quad([e.b[0], 0, e.b[1]], [e.a[0], 0, e.a[1]], [e.a[0], H, e.a[1]], [e.b[0], H, e.b[1]], [e.n[0], 0, e.n[1]], 0, 0, e.len, H); } if (R() < .5) { G.mat(c); G.box(x, H + 4, z, w * .5, 8, dd * .5); } if (R() < .35) { G.mat([1, .07, .04], 14, 4, 0, R()); G.box(x, H + 1, z, 1.6, 1.6, 1.6); } }
  { // broadcasting mast on the horizon
    const x = 96, z = -430, H = 260; for (let k = 0; k < 13; k++) { const u = k / 13, v = (k + 1) / 13, r = q => 26 * pow(1 - q, 2.1) + 1.6; for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .6, c = a + PI / 2, P = (q, an) => [x + cos(an) * r(q), q * H, z + sin(an) * r(q)]; G.mat(k % 2 ? [1, .42, .16] : [1, .72, .42], 13, .55); G.beam(P(u, a), P(v, a), 1.3 - u * .7); G.beam(P(u, a), P(v, c), .7); G.beam(P(v, a), P(v, c), .8); } } G.mat([1, .7, .4], 13, .9); G.box(x, H * .54, z, 15, 6, 15, 1, 0, 0); G.box(x, H * .8, z, 6, 4, 6, 1, 0, 0); glow(x, H * .5, z, 90, [1, .45, .2], .12); }

  /* ---- railway across the avenue ---- */
  { const z = -82.5, y = 7.2; for (let x = -200; x < 200; x += 25) { G.mat([.20, .21, .27], 0, 0, .5); G.box(x + 12.5, y - .5, z, 25, 1.3, 9.4, 1, 0, 0); for (const s of [-1, 1]) { G.mat([.16, .20, .24], 0, 0, .6); G.box(x + 12.5, y + .55, z + s * 4.7, 25, 2.1, .22, 1, 0, 0); G.mat([.30, .32, .38], 0, 0, .6); for (let i = 0; i < 25; i += 2.5) G.box(x + i, y + .5, z + s * 4.86, .22, 2.2, .16); G.beam([x, y + 1.62, z + s * 4.7], [x + 25, y + 1.62, z + s * 4.7], .2); } G.mat([.24, .24, .30], 0, 0, .4); for (const s of [-1, 1]) G.box(x + 12.5, 3.3, z + s * 2.8, 1.5, 6.6, 1.5); for (const s of [-1, 1]) { G.mat([.24, .25, .3]); G.beam([x + 6, y, z + s * 4.4], [x + 6, y + 6.4, z + s * 4.4], .2); } G.beam([x + 6, y + 6.2, z - 4.4], [x + 6, y + 6.2, z + 4.4], .16); for (const s of [-1, 1]) G.beam([x - 19, y + 5.6, z + s * 2], [x + 6, y + 5.6, z + s * 2], .05); }
    for (let i = -3; i <= 3; i++) { G.mat([1, .82, .55], 13, 2.4); G.box(i * 3.4, y - 1.2, z + 3.6, .9, .1, .2, 1, 0, 0); } glow(0, y - 1.4, z + 4, 7, [1, .7, .4], .12, 2.2);
    G.mat([.05, .05, .07]); G.box(0, y + .7, z + 4.95, 15, 1.7, .12); setBid(0); sign(-3.8, y + .7, z + 5.05, 6.4, 1.5, N_, atlas.H[5]); sign(3.8, y + .7, z + 5.05, 6.4, 1.5, N_, atlas.H[8]); }

  /* ---- street furniture ---- */
  const lamp = (x, z, dx, dz, h = 8.4) => { G.mat([.11, .12, .17], 0, 0, .7); G.cyl(x, 0, z, .14, .085, h, 8, false); G.cyl(x, 0, z, .24, .2, .9, 8); let p = [x, h - .1, z]; for (let i = 1; i <= 5; i++) { const u = i / 5, q = [x + dx * 2.3 * u, h - .1 + .85 * sin(u * PI / 2), z + dz * 2.3 * u]; G.beam(p, q, .1); p = q; } G.box(p[0] + dx * .35, p[1] + .02, p[2] + dz * .35, .95, .14, .36, dx, dz, 0); G.mat([1, .88, .70], 13, 7); G.box(p[0] + dx * .35, p[1] - .06, p[2] + dz * .35, .8, .05, .27, dx, dz, 0); const X = p[0] + dx * .35, Z = p[2] + dz * .35; glow(X, p[1], Z, 2.6, [1, .84, .62], .32); const n = 14, H2 = p[1] - .1; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = (i + 1) / n * TAU, m = q => [cos(q), sin(q)], [a0, a1] = m(a), [c0, c1] = m(c), i0 = cones.n; cones.P.push(X + a0 * 2.9, 0, Z + a1 * 2.9, X + c0 * 2.9, 0, Z + c1 * 2.9, X + c0 * .3, H2, Z + c1 * .3, X + a0 * .3, H2, Z + a1 * .3); cones.N.push(a0, 0, a1, c0, 0, c1, c0, 0, c1, a0, 0, a1); cones.U.push(0, 0, 1, 0, 1, 1, 0, 1); for (let k = 0; k < 4; k++) cones.S.push(1, .82, .6, .115); cones.I.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); cones.n += 4; } };
  setBid(0); for (const s of [-1, 1]) { for (const z of [-24, -41, -58]) lamp(s * 12.3, z, -s, 0); for (const z of [24, 42, 62, 84]) lamp(s * 12.3, z, -s, 0); for (const z of [-96, -116, -138, -160]) lamp(s * 6.6, z, -s, 0, 7); for (const x of [26, 46, 68, 92, 118]) { lamp(x, s * 12.3, 0, -s); lamp(-x, s * 12.3, 0, -s); } }
  // signals: mast arm over the road, horizontal three-lamp heads, pedestrian heads
  const signal = (x, z, dx, dz, green) => { G.mat([.20, .21, .27], 0, 0, .6); G.cyl(x, 0, z, .16, .12, 6.7, 10, false); G.beam([x, 6.3, z], [x + dx * 6.2, 6.6, z + dz * 6.2], .13); G.beam([x, 5.4, z], [x + dx * 2.2, 6.35, z + dz * 2.2], .08);
    const hx = x + dx * 5.3, hz = z + dz * 5.3, face = abs(dx) > .5 ? [0, z < 0 ? 1 : -1] : [x < 0 ? 1 : -1, 0]; for (const f of [face, [-face[0], -face[1]]]) { const T = [f[1], -f[0]]; G.mat([.10, .11, .15], 0, 0, .5); G.box(hx + f[0] * .28, 6.55, hz + f[1] * .28, 1.55, .5, .28, T[0], T[1], 0); [[.1, 1, .75], [1, .75, .1], [1, .10, .08]].forEach((c, i) => { const on = (i === 2) !== !!green && i !== 1 || (green && i === 0), X = hx + T[0] * (i - 1) * .47 + f[0] * .44, Z = hz + T[1] * (i - 1) * .47 + f[1] * .44; G.mat(c, 13, on ? 8 : .05); const pts = []; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; pts.push([X + T[0] * cos(a) * .18, 6.55 + sin(a) * .18, Z + T[1] * cos(a) * .18]); } G.fan(pts, [f[0], 0, f[1]]); G.mat([.08, .09, .12]); G.box(X + f[0] * .1, 6.77, Z + f[1] * .1, .42, .04, .24, T[0], T[1], 0); if (on) glow(X, 6.55, Z, 1.5, c, .42); }); }
    for (const f of [[-Math.sign(x), 0], [0, -Math.sign(z)]]) { const T = [f[1], -f[0]]; G.mat([.10, .11, .15], 0, 0, .5); G.box(x + f[0] * .32, 2.9, z + f[1] * .32, .42, .86, .26, T[0], T[1], 0); G.mat([1, .10, .08], 13, 5); G.box(x + f[0] * .46, 3.1, z + f[1] * .46, .26, .28, .03, T[0], T[1], 0); G.mat([.1, .9, .7], 13, .06); G.box(x + f[0] * .46, 2.7, z + f[1] * .46, .26, .28, .03, T[0], T[1], 0); glow(x + f[0] * .5, 3.1, z + f[1] * .5, .9, [1, .12, .1], .3); } };
  signal(14.6, -14.9, -1, 0, 0); signal(-14.6, 14.9, 1, 0, 0); signal(-14.9, -14.6, 0, 1, 1); signal(14.9, 14.6, 0, -1, 1);
  still.fine = 1; // guard rails
  const rail = (x0, z0, x1, z1) => { const L = hypot(x1 - x0, z1 - z0), n = max(1, round(L / 2)); G.mat([.50, .52, .60], 0, 0, .8); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); G.cyl(x, .1, z, .045, .045, .85, 6); } for (const y of [.45, .92]) G.beam([x0, y, z0], [x1, y, z1], .055); for (let i = 0; i < n; i++) { const a = [lerp(x0, x1, (i + .1) / n), .68, lerp(z0, z1, (i + .1) / n)], c = [lerp(x0, x1, (i + .9) / n), .68, lerp(z0, z1, (i + .9) / n)]; G.beam(a, c, .02, .3); } };
  for (const s of [-1, 1]) { for (const [a, c] of [[-22, -38], [-43, -57], [22, 39], [45, 60]]) rail(s * 11.6, a, s * 11.6, c); for (const [a, c] of [[22, 42], [50, 64], [-22, -42], [-50, -64]]) rail(a, s * 11.6, c, s * 11.6); }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * PI / 2, x = sx * (15.4 - 3.9 * cos(a)), z = sz * (15.4 - 3.9 * sin(a)); G.mat([.12, .12, .16], 0, 0, .7); G.cyl(x + sx * 1.0, .15, z + sz * 1.0, .1, .09, .8, 8); G.mat([.95, .6, .1], 12, .25); G.cyl(x + sx * 1.0, .8, z + sz * 1.0, .102, .102, .07, 8, false); }
  still.fine = 0; // vending machines, with a glow pool in front of them
  const vend = (x, z, n, c) => { const T = [n[1], -n[0]]; G.mat(c, 0, 0, .7); G.box(x, 1.08, z, 1.05, 1.86, .74, T[0], T[1]); G.mat([.05, .05, .06]); G.box(x, .16, z, 1, .1, .7, T[0], T[1]); sign(x + n[0] * .38, 1.2, z + n[1] * .38, .94, 1.5, n, atlas.vend); glow(x + n[0] * .9, 1.2, z + n[1] * .9, 1.7, [.7, .85, 1], .16); };
  [[-25.2, -17.3, N_, [.55, .06, .08]], [-24, -17.3, N_, [.8, .82, .88]], [-16.5, -31, E_, [.08, .2, .5]], [-16.5, -32.2, E_, [.75, .76, .82]], [16.4, -35, W_, [.6, .08, .1]], [16.4, -36.2, W_, [.8, .8, .85]], [-46, -16.7, N_, [.1, .3, .55]], [-47.2, -16.7, N_, [.7, .1, .1]], [38, -16.8, N_, [.8, .8, .85]], [39.2, -16.8, N_, [.1, .25, .5]], [-31, 16.9, S_, [.6, .1, .1]], [-32.2, 16.9, S_, [.8, .8, .86]], [17.4, 25, W_, [.12, .3, .5]], [17.4, 26.2, W_, [.82, .82, .86]]].forEach(a => vend(...a));
  still.fine = 1; // poles and wires on the cross street
  for (const [s, xs] of [[-1, [-36, -58, -80, -104, -130]], [1, [-28, -52, -78, -104, -130]], [-1, [32, 56, 80, 106, 132]], [1, [34, 60, 86, 112]]]) { let pv = null; for (const x of xs) { const z = s * 15.2; G.mat([.24, .23, .27], 0, 0, .3); G.cyl(x, 0, z, .19, .13, 11.5, 8); G.mat([.18, .18, .22], 0, 0, .3); for (const y of [10.6, 9.7]) G.beam([x, y, z - 1.1], [x, y, z + 1.1], .11); for (const [dy, dz] of [[10.75, -1], [10.75, 0], [10.75, 1], [9.85, -.8], [9.85, .8]]) { G.mat([.7, .7, .75], 0, 0, .8); G.cyl(x, dy - .08, z + dz, .05, .05, .16, 6); } G.mat([.30, .31, .36], 0, 0, .4); G.cyl(x + .1, 7.7, z - s * .55, .32, .32, 1, 10); G.mat([.10, .10, .13]); G.box(x, 6.4, z, .5, .8, .4); if (pv !== null) for (const [y, dz, sag] of [[10.85, -1, .9], [10.85, 0, 1], [10.85, 1, .8], [9.95, -.8, 1.2], [9.95, .8, 1.1], [6.8, .1, 1.5], [6.6, .2, 1.3], [6.5, 0, 1.7]]) { G.mat([.022, .022, .035]); let q = null; for (let i = 0; i <= 9; i++) { const u = i / 9, c = [lerp(pv, x, u), y - sag * 4 * u * (1 - u), z + dz]; if (q) G.beam(q, c, y < 8 ? .055 : .035); q = c; } } pv = x; } G.mat([.022, .022, .035]); }
  still.fine = 0; // cars: lofted body, separate glass band
  const car = (x, z, a, c, taxi, lights) => { const ca = cos(a), sa = sin(a), W = (l, y, w) => [x + ca * l - sa * w, y, z + sa * l + ca * w], ring = (l, y0, y1, y2, w0, w1, w2) => [W(l, y0, w0), W(l, y1, w1), W(l, y2, w2), W(l, y2, -w2), W(l, y1, -w1), W(l, y0, -w0)];
    G.mat(c, 15, 0, .8); const prof = [[-2.25, .38, .6, .78, .66, .78, .68], [-2.12, .26, .62, .95, .76, .84, .72], [-1.5, .24, .64, 1.0, .82, .87, .76], [0, .24, .64, .96, .83, .88, .77], [1.05, .24, .62, .93, .82, .87, .76], [1.9, .26, .6, .78, .78, .84, .70], [2.2, .36, .55, .66, .66, .76, .62]].map(p => ring(...p)); G.loft(prof); const flatN = i => { const r = prof[i]; const n = i ? [ca, 0, sa] : [-ca, 0, -sa]; G.fan(i ? [...r].reverse() : r, n); }; flatN(0); flatN(6);
    const cab = [[-1.75, .98, .72, .98], [-1.15, .97, .74, 1.42], [-.2, .95, .75, 1.46], [.45, .95, .75, 1.42], [1.2, .92, .73, .94]]; G.mat([.01, .01, .02], 16); G.loft(cab.map(([l, y, w, t]) => [W(l, y, w), W(l, t, w * .84), W(l, t, -w * .84), W(l, y, -w)]), false); G.mat(c, 15, 0, .8); G.loft([[-1.2, 1.43], [-.2, 1.475], [.5, 1.43]].map(([l, t]) => [W(l, t - .03, .65), W(l, t + .02, .55), W(l, t + .02, -.55), W(l, t - .03, -.65)]), false); for (const s of [-1, 1]) for (const [l0, y0, w0, l1, y1, w1] of [[-1.75, .98, .73, -1.15, 1.43, .63], [.45, 1.43, .64, 1.2, .93, .74], [-.35, .95, .76, -.3, 1.46, .64]]) G.beam(W(l0, y0, w0 * s), W(l1, y1, w1 * s), .07);
    for (const l of [-1.38, 1.38]) for (const s of [-1, 1]) { const n = [-sa * s, 0, ca * s]; for (const [r, w, m, e] of [[.33, .86, [.012, .012, .016], 0], [.2, .87, [.42, .43, .5], 0]]) { G.mat(m, 0, e, .6); const pts = []; for (let k = 0; k < 16; k++) { const t = k / 16 * TAU * s; pts.push(W(l + cos(t) * r, .33 + sin(t) * r, w * s)); } G.fan(pts, n); } }
    const L = lights; for (const s of [-1, 1]) { G.mat([1, .06, .04], 12, L ? 3.2 : .25); let p = W(-2.26, .74, .56 * s); G.box(p[0], p[1], p[2], .34, .13, .05, -sa, ca, 0); if (L) glow(p[0] - ca * .1, p[1], p[2] - sa * .1, .8, [1, .08, .05], .3, 1, 0); G.mat([1, .95, .85], 12, L ? 7 : .3); p = W(2.2, .62, .55 * s); G.box(p[0], p[1], p[2], .36, .14, .06, -sa, ca, 0); if (L) glow(p[0] + ca * .15, p[1], p[2] + sa * .15, 1.6, [1, .92, .8], .28, 1.4, 0); }
    if (taxi) { G.mat([1, .72, .25], 12, 2.4); const p = W(-.2, 1.56, 0); G.box(p[0], p[1], p[2], .5, .16, .2, -sa, ca, 0); glow(p[0], p[1], p[2], .9, [1, .7, .3], .3, 1, 0); } G.mat([.6, .62, .66], 0, 0, .5); for (const e of [-2.27, 2.23]) { const p = W(e, .5, 0); G.box(p[0], p[1], p[2], .34, .16, .03, -sa, ca, 0); } };
  const CARS = [[-5.2, -23.6, PI / 2, [.42, .30, .03], 1, 1], [-9.8, -30.4, PI / 2 + .04, [.05, .06, .09], 0, 0], [9.8, -27, -PI / 2, [.03, .10, .13], 1, 1], [9.6, -46, -PI / 2, [.30, .31, .36], 0, 0], [-9.6, -52, PI / 2, [.18, .02, .03], 0, 1], [24.5, 5, PI, [.36, .37, .42], 0, 1], [31, 8.7, PI + .05, [.40, .28, .03], 1, 0], [-25, -5.4, 0, [.04, .05, .08], 1, 1], [-32, -9, -.06, [.32, .33, .37], 0, 0], [5.4, 24.5, -PI / 2, [.05, .13, .10], 1, 1], [9.2, 31, -PI / 2, [.35, .04, .05], 0, 0], [-9.4, 27, PI / 2, [.36, .37, .42], 0, 0], [44, -9.2, 0, [.05, .05, .08], 0, 0], [-52, 8.8, PI, [.4, .29, .04], 1, 0], [4.4, -66, -PI / 2, [.33, .34, .4], 0, 1]];
  for (const c of CARS) car(...c);
  // abandoned barricades with amber blinkers, cones, umbrellas, crates
  const barricade = (x, z, a) => { const t = [cos(a), sin(a)]; for (const s of [-1, 1]) { G.mat([.75, .5, .06], 0, 0, .5); G.beam([x + t[0] * s * .7 - t[1] * .3, .02, z + t[1] * s * .7 + t[0] * .3], [x + t[0] * s * .7, .95, z + t[1] * s * .7], .05); G.beam([x + t[0] * s * .7 + t[1] * .3, .02, z + t[1] * s * .7 - t[0] * .3], [x + t[0] * s * .7, .95, z + t[1] * s * .7], .05); } for (let i = 0; i < 8; i++) { G.mat(i % 2 ? [.04, .04, .05] : [.85, .58, .05], 0, 0, .5); const u = (i - 3.5) * .21; G.box(x + t[0] * u, .78, z + t[1] * u, .21, .26, .05, t[0], t[1], 0); } G.mat([1, .5, .05], 14, 5, 0, R()); G.box(x, 1.0, z, .12, .14, .12); };
  [[-13, -21.2, .1], [-10.8, -21.4, -.05], [12.4, -21.6, .2], [21.6, 9.5, 1.5], [21.4, -9.3, 1.7], [-21.5, 6.6, 1.55], [-21.7, 8.8, 1.62], [7.5, 21.4, .1], [-6, 21.6, -.12]].forEach(a => barricade(...a));
  for (const [x, z] of [[-3.6, -21.5], [-1.9, -21.7], [2.3, -21.4], [4.6, -21.6], [21.6, -5.4], [21.4, -2.6], [-21.4, 2.6], [2, 21.6], [4, 21.4]]) { G.mat([.9, .2, .04], 0, 0, .5); G.box(x, .03, z, .4, .05, .4); G.cyl(x, .05, z, .15, .035, .66, 10); G.mat([.85, .85, .9], 12, .22); G.cyl(x, .30, z, .101, .078, .13, 10, false); }
  for (const [x, z, c] of [[-14.9, -19.6, [.6, .08, .1]], [19.4, -15.6, [.1, .3, .55]], [15.8, 18.8, [.55, .56, .6]], [-18.2, 15.9, [.4, .1, .4]]]) { const t = R() * 6; for (let i = 0; i < 8; i++) { G.mat(c.map(v => v * (i % 2 ? 1 : .8)), 0, 0, .8); const a = t + i / 8 * TAU, d = t + (i + 1) / 8 * TAU; const p = [x, .55, z], q = [x + cos(a) * .55, .2 + .15 * sin(a), z + sin(a) * .55], r = [x + cos(d) * .55, .2 + .15 * sin(d), z + sin(d) * .55]; G.fan([p, r, q], [0, .9, .3]); } }
  for (let i = 0; i < 46; i++) { const s = pick([[-15.9, rr(-44, -20)], [15.9, rr(-72, -20)], [rr(-75, -40), -16.2], [rr(24, 90), -16.2], [rr(-70, -22), 16.4], [rr(24, 70), 16.6], [15.4, rr(24, 60)], [-15.4, rr(26, 60)]]), c = pick([[.1, .25, .5], [.5, .4, .1], [.3, .3, .34], [.45, .08, .1]]); G.mat(c, 0, 0, .3); const h = rr(.3, .9); G.box(s[0] + rr(-.2, .2), .15 + h / 2, s[1], rr(.35, .7), h, rr(.35, .6), 1, 0); }
  // bus shelter, police box, subway entrance
  { G.mat([.18, .2, .27], 0, 0, .7); for (const x of [23, 27.5]) for (const z of [13, 14.4]) G.beam([x, 0, z], [x, 2.7, z], .09); G.box(25.2, 2.75, 13.7, 5.6, .14, 2.1); G.mat([.8, .9, 1], 13, 2.6); G.box(25.2, 2.66, 13.7, 4.6, .04, .3, 1, 0, 0); glow(25.2, 2.5, 13.7, 3, [.7, .85, 1], .15, 1.6); sign(23, 1.45, 13.7, 1.3, 1.9, W_, atlas.poster, 7); sign(22.95, 1.45, 13.7, 1.3, 1.9, E_, atlas.poster, 7); G.mat([.3, .2, .12]); G.box(25.4, .6, 14.2, 3.6, .08, .4); }
  { const x = -22.5, z = 14.6; G.mat([.20, .22, .30], 0, 0, .7); for (const s of [-1, 1]) { G.box(x, .75, z + s * 1.5, 6, 1.2, .16); G.mat([.42, .44, .52], 0, 0, .8); G.beam([x - 3, 1.45, z + s * 1.5], [x + 3, 1.45, z + s * 1.5], .08); G.mat([.20, .22, .30], 0, 0, .7); for (const u of [-3, 0, 3]) G.beam([x + u, 1.3, z + s * 1.5], [x + u, 3.1, z + s * 1.5], .1); } G.box(x, 3.2, z, 6.8, .2, 3.7, 1, 0, 0); G.mat([.55, .8, 1], 13, 2.2); G.box(x + 3.45, 3.2, z, .08, .5, 3.4, 1, 0, 0); G.box(x, 3.08, z, 5, .04, .4, 1, 0, 0); G.mat([.02, .02, .03]); G.box(x - .2, .16, z, 5.6, .02, 2.8); glow(x + 3.6, 3, z, 3, [.5, .75, 1], .16); }
  setBid(0);
  return { still, cuttable, SS, SC, screens, glows, cones, caps, cutInfo };
}

/* ================================================================ public */
const col = (r, g, b) => new THREE.Color(r, g, b);
const NIGHT = { up: [.007, .015, .062], haze: [.034, .044, .125], moon: [.060, .120, .270], neon: [.115, .028, .100], hi: [.032, .053, .150], lo: [.058, .050, .135], key: [.34, .54, 1.05], sun: [0, 0, 0], cLo: [.012, .018, .056], cHi: [.036, .050, .135] };
const DAWN = { up: [.075, .165, .50], haze: [.52, .23, .33], moon: [1.15, .50, .24], neon: [.06, .01, .02], hi: [.175, .165, .36], lo: [.105, .085, .19], key: [2.1, .95, .42], sun: [1.5, .66, .24], cLo: [.13, .12, .34], cHi: [.44, .20, .36] };
const GREY = { neon: [0, 0, 0], lo: [.040, .046, .105] }; // what a blackout leaves
const SCREEN_COL = [[1, .34, .10], [.25, .60, 1], [1, .34, .22], [1, .26, .48], [.22, .55, 1], [.62, .32, .85]];

export function createCity({ quality = 1 } = {}) {
  const group = new THREE.Group(), lights = new THREE.Group(), atlas = signAtlas(), noise = noiseTexture();
  const set = buildSet(atlas, quality), rnd = mulberry(99), rr = (a, b) => a + (b - a) * rnd();
  const v3 = () => new THREE.Vector3(), u = v => ({ value: v });
  const U = { uT: u(0), uPower: u(1), uDawn: u(0), uDark: u(0), uRefl: u(0), uCut: u(0), uTr: u(0), uTrZ: u(-14), uTrGlow: u(0), uTrCool: u(0), uFlash: u(v3()), uFlashPos: u(v3()), uMoon: u(new THREE.Vector3(.045, .405, -1).normalize()), uKeyDir: u(new THREE.Vector3(.62, .62, -.42).normalize()), uKeyCol: u(v3()), uSkyUp: u(v3()), uHaze: u(v3()), uHazeMoon: u(v3()), uHazeNeon: u(v3()), uAmbHi: u(v3()), uAmbLo: u(v3()),
    uLP: u([]), uLC: u([]), uCutP: u(new THREE.Vector4(...CUT_N, CUT_D)), uNoise: u(noise), uFall: u(Array.from({ length: NC }, () => new THREE.Matrix4())), uSigns: u(atlas.tex), uGlyph: u([3, 5, 7, 10, 13, 11, 1, 6].map(i => atlas.H[i]).map(r => new THREE.Vector4(r.u0, r.v0, r.u1, r.v1))), uGlyphQ: u([0, 1, 3, 5, 7, 1, 3, 5].map(i => atlas.Q[i]).map(r => new THREE.Vector4(r.u0, r.v0, r.u1, r.v1))),
    uTexM: u(new THREE.Matrix4()), uRef: u(null), uRain: u(0), uRainT: u(0), uFreeze: u(0), uPix: u(.001), uSunCol: u(v3()), uCloudLo: u(v3()), uCloudHi: u(v3()), uMoonK: u(1) };
  const LOW = { value: 0 }, UPP = { value: 1 };
  const mat = (vertexShader, fragmentShader, o = {}, upper = LOW) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...U, uUpper: upper }, ...o });
  const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const mesh = (g, m, cull = false, parent = group) => { const o = new THREE.Mesh(g, m); o.frustumCulled = cull; o.matrixAutoUpdate = false; parent.add(o); return o; };
  const packed = o => { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', f(o.P, 3)); g.setAttribute('normal', f(o.N, 3)); if (o.U) g.setAttribute('uv', f(o.U, 2)); if (o.S) g.setAttribute('aS', f(o.S, 4)); if (o.A) { g.setAttribute('aA', f(o.A, 4)); g.setAttribute('aB', f(o.B, 4)); g.setAttribute('aD', f(o.D, 4)); } g.setIndex(o.I); return g; };

  /* ---- buildings, signs, screens : standing and severed ---- */
  const upper = new THREE.Group(); upper.visible = false; group.add(upper);
  const mCity = mat(VCITY, FCITY), mCityU = mat(VCITY, FCITY, { side: THREE.DoubleSide }, UPP), gCut = set.cuttable.geometry();
  const fine = []; for (const s of set.still.split()) { const m = mesh(s.geometry, mCity, true); if (s.fine) fine.push(m); } mesh(gCut, mat(VCITY, FCITY, { side: THREE.DoubleSide })); mesh(gCut, mCityU, false, upper);
  const mSign = mat(VSIGN, FSIGN), gSC = packed(set.SC), gScr = packed(set.screens); mesh(packed(set.SS), mSign); mesh(gSC, mSign); mesh(gSC, mat(VSIGN, FSIGN, {}, UPP), false, upper);
  mesh(gScr, mat(VSIGN, FSCREEN)); mesh(gScr, mat(VSIGN, FSCREEN, {}, UPP), false, upper);
  const gCap = packed(set.caps), capL = mesh(gCap, mat(VSEC, FSEC, { side: THREE.DoubleSide })); mesh(gCap, mat(VSEC, FSEC, { side: THREE.DoubleSide }, UPP), false, upper);

  /* ---- ground ---- */
  const ground = { P: [], N: [], S: [], I: [], n: 0 }, gv = (x, y, z, n, k) => { ground.P.push(x, y, z); ground.N.push(...n); ground.S.push(k, 0, 0, 0); return ground.n++; };
  { const i = gv(-700, 0, 700, [0, 1, 0], 0); gv(700, 0, 700, [0, 1, 0], 0); gv(700, 0, -700, [0, 1, 0], 0); gv(-700, 0, -700, [0, 1, 0], 0); ground.I.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  const slab = poly => { const p = [...poly].reverse(), i = ground.n; for (const q of p) gv(q[0], .15, q[1], [0, 1, 0], 1); for (let k = 2; k < p.length; k++) ground.I.push(i, i + k - 1, i + k); for (const e of edges(poly)) { const n = [e.n[0], 0, e.n[1]], j = gv(e.b[0], 0, e.b[1], n, 2); gv(e.a[0], 0, e.a[1], n, 2); gv(e.a[0], .15, e.a[1], n, 2); gv(e.b[0], .15, e.b[1], n, 2); ground.I.push(j, j + 1, j + 2, j, j + 2, j + 3); } };
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { let p = rect(sx > 0 ? 11 : -500, sx > 0 ? 500 : -11, sz > 0 ? 11 : -500, sz > 0 ? 500 : -11); for (let i = 0; i <= 8; i++) { const a = i / 8 * PI / 2, n = [cos(a) * sx, sin(a) * sz]; p = clip(p, -n[0], -n[1], -(15.4 * (cos(a) + sin(a)) - 4.4)); } slab(p); }
  slab([[-11, -500], [-5.6, -500], [-5.6, -78], [-11, -60]]); slab([[5.6, -500], [11, -500], [11, -60], [5.6, -78]]);
  const road = mesh(packed(ground), mat(VROAD, FROAD)); road.renderOrder = 2;

  /* ---- sky ---- */
  const sky = mesh(new THREE.IcosahedronGeometry(1, 4), mat(VSKY, FSKY, { side: THREE.BackSide, depthWrite: false })); sky.renderOrder = 4;

  /* ---- instanced quads ---- */
  const quads = (n, attrs) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const k in attrs) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(attrs[k][0]), attrs[k][1])); g.instanceCount = n; return g; };
  const flat = a => [].concat(...a), rands = n => Array.from({ length: n * 4 }, rnd), nRain = round(12000 * quality), nSpl = round(1300 * quality);
  const cone = mesh(packed(set.cones), mat(VCONE, FCONE, { ...add, side: THREE.DoubleSide })); cone.renderOrder = 6;
  // haze banks drifting in the streets
  const HZ = [[0, 7, -44, 20, [.5, .16, .55], .055], [-6, 9, -72, 24, [.16, .34, .8], .06], [4, 10, -104, 26, [.8, .2, .42], .08], [0, 14, -150, 34, [.3, .3, .9], .10], [0, 20, -188, 46, [.45, .3, .85], .10], [-60, 9, 0, 26, [.7, .22, .4], .06], [-110, 14, 0, 36, [.25, .3, .85], .08], [62, 9, 0, 26, [.2, .5, .8], .055], [115, 14, 0, 36, [.5, .25, .8], .08], [0, 9, 62, 26, [.75, .4, .25], .055], [0, 14, 115, 36, [.35, .28, .85], .08], [-46, 6, -38, 14, [1, .3, .1], .07]];
  for (const h of HZ) set.glows.push({ p: h.slice(0, 4), c: [...h[4], h[5]], x: [-1, 0, 1.7] });
  const glow = mesh(quads(set.glows.length, { aG: [flat(set.glows.map(g => g.p)), 4], aC: [flat(set.glows.map(g => g.c)), 4], aX: [flat(set.glows.map(g => g.x)), 3] }), mat(VGLOW, FGLOW, add)); glow.renderOrder = 7;
  const rain = mesh(quads(nRain, { aR: [rands(nRain), 4] }), mat(VRAIN, FRAIN, add)); rain.renderOrder = 9; const splash = mesh(quads(nSpl, { aR: [rands(nSpl), 4] }), mat(VSPLASH, FSPLASH, add)); splash.renderOrder = 8;

  /* ---- the slash ---- */
  const cuts = set.cutInfo.map(c => { let q = c.poly, cx = 0, cz = 0; for (const p of q) { cx += p[0] / q.length; cz += p[1] / q.length; } const y = cutY(cx, cz); return { ...c, cx, cz, y, delay: clamp((cx + 60) / 110) * .13 + rnd() * .03, yaw: (rnd() - .5) * .5, tip: rr(.75, 1.15) }; });
  const SPAN = .60, chunks = { p: [], v: [], r: [] }, dust = { p: [], v: [], r: [] }, down = (() => { const h = [CUT_N[0] * CUT_N[1], CUT_N[1] * CUT_N[1] - 1, CUT_N[2] * CUT_N[1]], l = hypot(...h); return h.map(v => v / l); })();
  cuts.forEach(c => { const [x0, x1, z0, z1] = c.box, area = (x1 - x0) * (z1 - z0), nc = round(70 + area * .10), t0 = .1 + c.delay;
    for (let i = 0; i < nc; i++) { const e = edges(c.poly)[floor(rnd() * c.poly.length) % c.poly.length], p = e.at(rnd() * e.len, .2), late = rnd(); chunks.p.push(p[0], min(cutY(p[0], p[1]), c.H) + rr(-1, 1.5) + late * 4, p[1], t0 + .02 + late * SPAN * .5); chunks.v.push(e.n[0] * rr(1, 7) + down[0] * rr(1, 7), rr(-1, 6), e.n[1] * rr(1, 6) + rr(0, 3), rr(.18, .55) + (rnd() < .22 ? rr(.4, 1.5) : 0)); chunks.r.push(rnd(), rnd(), rnd(), rr(-2, 2)); }
    // sparks of dust along the cut, then the boil at street level
    for (let i = 0; i < 9; i++) { const e = edges(c.poly)[floor(rnd() * c.poly.length) % c.poly.length], p = e.at(rnd() * e.len, .5); dust.p.push(p[0], min(cutY(p[0], p[1]), c.H), p[1], t0 + rnd() * .12); dust.v.push(e.n[0] * rr(2, 6) + down[0] * 5, rr(-7, 1), e.n[1] * rr(2, 6) + 1, rr(.28, .5)); dust.r.push(rr(3, 6.5), rnd(), rnd(), .0); }
    for (let i = 0; i < 40; i++) { const e = edges(c.poly)[floor(rnd() * c.poly.length) % c.poly.length], p = e.at(rnd() * e.len, rr(0, 4)), late = rnd(); dust.p.push(p[0] + down[0] * rr(0, 7), rr(0, 4), p[1] + rr(-2, 2), t0 + SPAN * (.42 + .42 * late)); dust.v.push(e.n[0] * rr(1, 6) + rr(-2, 2), rr(3, 22) * (1 - late * .4), e.n[1] * rr(1, 6) + rr(-1, 2), rr(.3, .6)); dust.r.push(rr(6, 14), rnd(), rnd(), rnd() < .35 ? rr(.15, .42) : 0); } });
  const nCh = chunks.p.length / 4, nDu = dust.p.length / 4, gChunk = new THREE.InstancedBufferGeometry(), ico = (() => { const b = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), a = b.attributes.position, h = (x, y, z, k) => { const v = sin(x * 91.7 + y * 47.3 + z * 23.1 + k * 7.7) * 9973; return (v - floor(v) - .5) * .46; }; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, x + h(x, y, z, 1), y + h(x, y, z, 2) * .6, z + h(x, y, z, 3)); } b.computeVertexNormals(); return b; })(); gChunk.setAttribute('position', ico.attributes.position); gChunk.setAttribute('normal', ico.attributes.normal); for (const [k, a] of [['aP', chunks.p], ['aV', chunks.v], ['aR', chunks.r]]) gChunk.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); gChunk.instanceCount = nCh;
  const chunk = mesh(gChunk, mat(VCHUNK, FCHUNK)), puff = mesh(quads(nDu, { aP: [dust.p, 4], aV: [dust.v, 4], aR: [dust.r, 4] }), mat(VDUST, FDUST, { transparent: true, depthWrite: false })); puff.renderOrder = 5; chunk.visible = puff.visible = false;
  const M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), QT = new THREE.Quaternion(), AX = new THREE.Vector3(down[2], 0, -down[0]).normalize(), UPV = new THREE.Vector3(0, 1, 0), Q2 = new THREE.Quaternion();
  function fall(c) { U.uFall.value.forEach(m => m.identity()); for (const k of cuts) { const q = max(0, (c - .1 - k.delay) / SPAN), s = min(10.5, 1.5 * smooth(0, .10, q) + 13 * pow(q, 1.6)), g = max(0, q - .20) / .80, dy = -(k.H * .35 + 30) * g * g * 1.6, a = k.tip * pow(g, 1.7) * .95, py = max(k.y, 4);
    QT.setFromAxisAngle(AX, a); Q2.setFromAxisAngle(UPV, k.yaw * g); QT.multiply(Q2); M1.makeRotationFromQuaternion(QT); M2.makeTranslation(-k.cx, -py, -k.cz); M1.multiply(M2); M2.makeTranslation(k.cx + down[0] * s, py + down[1] * s + dy, k.cz + down[2] * s); U.uFall.value[k.bid - 1].copy(M2.multiply(M1)); } }

  /* ---- the bore ---- */
  const tr = { P: [], N: [], U: [], S: [], I: [], n: 0 }, zs = []; for (let i = 0; i <= 14; i++) zs.push(-23 + 9 * cos(i / 14 * PI / 2) * .9999); for (let z = -28; z > -600; z -= 4 + (-z - 28) * .05) zs.push(z); zs.push(-600);
  for (const z of zs) { const s = z > -23 ? sqrt(max(.0001, 81 - (z + 23) ** 2)) : 9, a0 = s > 5 ? Math.asin(5 / s) : PI / 2; for (let i = 0; i <= 48; i++) { const a = PI + a0 + (PI - 2 * a0) * i / 48, c = cos(a), q = sin(a), nz = z > -23 ? (z + 23) / 9 : 0; tr.P.push(c * s, s > 5 ? min(0, 5 + q * s) + (i % 48 ? 0 : .16) : 5 - s, z); tr.N.push(-c * sqrt(1 - nz * nz), -q * sqrt(1 - nz * nz), -nz); tr.U.push(i / 48, 0); tr.S.push(0, 0, 0, 0); tr.n++; } }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < 48; i++) { const p = j * 49 + i; tr.I.push(p, p + 1, p + 50, p, p + 50, p + 49); }
  const trench = mesh(packed(tr), mat(VROAD.replace('attribute vec4 aS;varying vec3 vO,vP,vN;', 'attribute vec4 aS;varying vec2 vU;varying vec3 vO,vP,vN;').replace('vS=aS;', 'vS=aS;vU=uv;'), FTRENCH, { side: THREE.DoubleSide })); trench.visible = false;
  // the working face at the head of the bore, below street level
  const face = mesh(new THREE.CircleGeometry(8.98, 40), mat(`uniform float uTrZ;varying vec3 vO,vP;varying float vBid;void main(){vBid=0.;vO=vP=vec3(position.x,position.y+5.,uTrZ+.05);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`, COMMON + `void main(){if(vP.y>.1)discard;float r=length(vP.xy-vec2(0.,5.))/9.;vec4 q=nz(vP.xy*.06+vec2(0.,uT*.12));vec3 c=mix(vec3(.10,.02,.30),vec3(1.1,.4,2.6),smoothstep(.35,.7,q.r+.25*r))*(.5+r*r*1.6);gl_FragColor=finish(c,vP);}`)); face.visible = false;
  const water = mesh(new THREE.PlaneGeometry(1, 1), mat(`uniform mat4 uTexM;uniform float uTrCool;varying vec4 vR;varying vec3 vO,vP;varying float vBid;void main(){vBid=0.;vec3 p=vec3(position.x*10.,-4.1+1.35*smoothstep(0.,1.,uTrCool),mix(-15.6,-600.,position.y+.5));vO=vP=p;vR=uTexM*vec4(p.x,0.,p.z,1.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, FWATER, { side: THREE.DoubleSide })); water.visible = false;

  /* ---- a train on the viaduct ---- */
  { const B = new Builder(); for (let k = 0; k < 6; k++) { const x = k * 20.4; for (const s of [-1, 1]) { const n = [0, s], X0 = s > 0 ? x : x + 19.8, X1 = s > 0 ? x + 19.8 : x; B.a = [4, 3 + k * 1.7, 2.2, 2.7]; B.c = [.42, .45, .50, .01]; B.d = [40, 1.6, 0, .8]; B.quad([X0, 7.55, s * 1.45], [X1, 7.55, s * 1.45], [X1, 10.35, s * 1.45], [X0, 10.35, s * 1.45], [0, 0, s], 0, .0, 19.8, 2.7); B.mat([.10, .75, .45], 0, 0, .8); B.box(x + 9.9, 8.05, s * 1.47, 19.8, .22, .03, 1, 0, 0); } B.mat([.30, .32, .37], 0, 0, .6); B.box(x + 9.9, 10.5, 0, 19.8, .35, 2.7); B.mat([.05, .05, .07]); B.box(x + 9.9, 7.35, 0, 19, .5, 2.4, 1, 0, 0); } for (const [x, s] of [[-.1, -1], [121.9, 1]]) { B.mat([.4, .43, .48], 15, 0, .8); B.box(x, 8.95, 0, .3, 2.8, 2.9); B.mat([1, .95, .8], 13, s > 0 ? 7 : .2); for (const q of [-.9, .9]) B.box(x + s * .18, 8.15, q, .05, .2, .35, 1, 0, 0); } var train = mesh(B.geometry(), mCity); }
  train.position.set(0, .95, -83.6);
  // the shared vertex shader works in world space, so the one moving object applies its own matrix first
  train.material = mat(VCITY.replace('vec3 p=place(position,aD.z,n);', 'vec3 p=place((modelMatrix*vec4(position,1.)).xyz,aD.z,n);'), FCITY);

  /* ---- lights for whatever the caller puts on the crossing ---- */
  const moon = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1), PL = [[-15, 9, -13], [15, 9, -13], [-14, 7, 15], [14, 6, 14]].map(p => { const l = new THREE.PointLight(0xffffff, 1, 70, 1); l.position.set(...p); return l; });
  moon.position.copy(U.uKeyDir.value).multiplyScalar(60); lights.add(moon, moon.target, hemi, ...PL);
  // spill on the painted set: [x, y, z, radius, colour or screen index, strength]
  const SP = [[-21.5, 16, -13, 50, 0, 1.5], [15, 14, -15, 50, 1, 1.5], [-44, 16, -12, 40, 2, 1.2], [-15.5, 13, 15.5, 44, 3, 1.35], [27, 12, 13.5, 44, 4, 1.3], [-13.6, 4, -32, 25, [1, .52, .20], 1.1], [13.6, 4, -34, 25, [1, .18, .45], 1.0], [-35, 4.5, -14.5, 24, [1, .36, .12], 1.3], [32, 4, -14, 24, [.15, .75, 1], 1.0], [-32, 4, 14, 24, [.55, .25, 1], 1.0], [36, 4, 14.5, 24, [1, .55, .2], 1.0], [-10, 5, -58, 30, [.12, .70, 1], 1.0], [11, 5, -56, 28, [1, .5, .18], .9], [0, 6, -104, 34, [1, .20, .42], 1.3], [0, 6, -142, 38, [.95, .5, .25], 1.3], [0, 5, 36, 34, [1, .55, .24], 1.0]];
  U.uLP.value = SP.map(s => new THREE.Vector4(...s.slice(0, 4))); U.uLC.value = SP.map(() => v3());

  /* ---- reflection ---- */
  const target = new THREE.WebGLRenderTarget(640, 400, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); U.uRef.value = target.texture; target.texture.wrapS = target.texture.wrapT = THREE.MirroredRepeatWrapping;
  const vcam = new THREE.PerspectiveCamera(), NP = new THREE.Vector3(0, 1, 0), eye = v3(), look = v3(), tmp = v3(), rot = new THREE.Matrix4(), plane = new THREE.Plane(), clipP = new THREE.Vector4(), q4 = new THREE.Vector4(); let height = 800;
  const hideInReflection = [];
  function reflect(renderer, scene, camera) {
    eye.setFromMatrixPosition(camera.matrixWorld); if (eye.y < .01) return; rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(eye); vcam.position.set(eye.x, -eye.y, eye.z); vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(NP); tmp.set(look.x, -look.y, look.z); vcam.lookAt(tmp); vcam.near = camera.near; vcam.far = camera.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix);
    U.uTexM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    // oblique near plane at the road, so nothing below it leaks in
    plane.setFromNormalAndCoplanarPoint(NP, tmp.set(0, .02, 0)).applyMatrix4(vcam.matrixWorldInverse); clipP.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = vcam.projectionMatrix, e = P.elements; q4.set((Math.sign(clipP.x) + e[8]) / e[0], (Math.sign(clipP.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clipP.multiplyScalar(2 / clipP.dot(q4)); e[2] = clipP.x; e[6] = clipP.y; e[10] = clipP.z + 1; e[14] = clipP.w; vcam.projectionMatrixInverse.copy(P).invert();
    const off = [road, trench, face, water, rain, splash, cone, ...fine, ...hideInReflection], was = off.map(o => o.visible); off.forEach(o => { o.visible = false; });
    const rt = renderer.getRenderTarget(), ac = renderer.autoClear, sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; U.uRefl.value = 1; renderer.setRenderTarget(target); renderer.render(scene, vcam); U.uRefl.value = 0; renderer.setRenderTarget(rt); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm; off.forEach((o, i) => { o.visible = was[i]; });
  }

  const mix3 = (k, d, pw = 1) => { const a = pw < 1 && GREY[k] ? GREY[k].map((v, i) => lerp(v, NIGHT[k][i], pw)) : NIGHT[k], b = DAWN[k]; return [0, 1, 2].map(i => lerp(a[i], b[i], d) + (k === 'haze' || k === 'moon' || k === 'hi' ? [.05, -.01, .03][i] * sin(d * PI) : 0)); };
  function update(t, camera, p = {}) {
    const { rain: ra = 0, rainT = t, freeze = 0, dawn = 0, power = 1, flash = [0, 0, 0], flashPos = [0, 2, 0], cut = 0, trench: tz = 0, dark = 0 } = p, d = clamp(dawn);
    U.uT.value = t; U.uPower.value = power; U.uDawn.value = d; U.uDark.value = clamp(dark); U.uCut.value = cut; U.uTr.value = tz; U.uTrZ.value = -14 - 586 * pow(clamp(tz * 2), 1.35); U.uTrGlow.value = tz > 0 ? (tz < .5 ? 1.5 : 1.5 * pow(1 - clamp(tz * 2 - 1), 1.8)) : 0; U.uTrCool.value = clamp(tz * 2 - 1);
    U.uFlash.value.set(...flash); U.uFlashPos.value.set(...flashPos); U.uRain.value = clamp(ra); U.uRainT.value = rainT; U.uFreeze.value = clamp(freeze); U.uPix.value = 2 / (camera.projectionMatrix.elements[5] * height); U.uMoonK.value = 1 - smooth(.15, .85, d); U.uKeyDir.value.set(lerp(.62, .50, d), lerp(.62, .34, d), lerp(-.42, -.80, d)).normalize(); moon.position.copy(U.uKeyDir.value).multiplyScalar(60);
    for (const [k, n] of [['uSkyUp', 'up'], ['uHaze', 'haze'], ['uHazeMoon', 'moon'], ['uHazeNeon', 'neon'], ['uAmbHi', 'hi'], ['uAmbLo', 'lo'], ['uKeyCol', 'key'], ['uSunCol', 'sun'], ['uCloudLo', 'cLo'], ['uCloudHi', 'cHi']]) U[k].value.set(...mix3(n, d, power));
    SP.forEach((s, i) => { let c = s[4]; if (typeof c === 'number') { const slot = t / 7 + c * .37, k = floor(slot); c = SCREEN_COL[((c + k) % 6 + 6) % 6]; if (slot - k < .04) c = [1.2, 1.2, 1.2]; } const k = s[5] * power * (1 - .72 * d); U.uLC.value[i].set(c[0] * k, c[1] * k, c[2] * k); });
    upper.visible = cut > .1 && cut < .985; chunk.visible = cut > .1; puff.visible = cut > .1; capL.visible = cut > .1 || tz > 0; if (cut > .1) fall(cut); trench.visible = tz > 0; face.visible = tz > 0 && tz < .5; water.visible = tz > .5;
    rain.visible = splash.visible = ra > .01; splash.visible = splash.visible && freeze < .6; cone.visible = power > .02 && d < .98;
    { const T = 46, u = ((t + 38) % T + T) % T; train.visible = u < 24 && tz === 0 && cut === 0 && power > .5; train.position.x = -330 + u * 25; train.updateMatrix(); train.updateMatrixWorld(true); }
    const k = 1 - clamp(dark), kc = U.uKeyCol.value, hi = U.uAmbHi.value, lo = U.uAmbLo.value; moon.color.setRGB(kc.x, kc.y, kc.z); moon.intensity = 3.2 * k; hemi.color.setRGB(hi.x, hi.y, hi.z); hemi.groundColor.setRGB(lo.x, lo.y, lo.z); hemi.intensity = 4.5 * k;
    [0, 1, 3, 4].forEach((j, i) => { const c = U.uLC.value[j]; PL[i].color.setRGB(c.x, c.y, c.z); PL[i].intensity = 9 * k; });
  }
  function setSize(w, h) { height = h; target.setSize(max(16, round(w * .5 * sqrt(quality))), max(16, round(h * .5 * sqrt(quality)))); }
  function fogColor(p = {}) { const d = clamp(p.dawn ?? 0), pw = p.power ?? 1, a = mix3('haze', d, pw), n = mix3('neon', d, pw), k = (1 - clamp(p.dark ?? 0)); return col(...a.map((v, i) => (v + n[i] * .5 * (.35 + .65 * pw)) * k)); }
  return { group, lights, update, reflect, hideInReflection, setSize, fogColor };
}
