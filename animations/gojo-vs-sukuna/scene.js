import { createPlayer } from '../lib/player.js';
import { narration } from '../lib/sound.js';
const root = document.getElementById('player'), view = root.querySelector('canvas.view');
const { sin, cos, PI, min, max, abs, hypot, floor, exp, sqrt, atan2 } = Math, TAU = PI * 2;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), lerp = (a, b, u) => a + (b - a) * u, st = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, out = u => 1 - (1 - clamp(u)) ** 3;
const H = n => { const v = sin(n * 127.1 + 3.7) * 43758.5453; return v - floor(v); };

const chapters = [
  { d: 7, title: 'Shibuya, 31 October', text: 'The crossing is empty.' },
  { d: 7, title: 'The strongest of today, the strongest in history', text: 'Neither of them hurries.' },
  { d: 8, title: 'Infinity', text: 'The punch never arrives. The space in front of it keeps dividing.' },
  { d: 10, title: 'Hand to hand', text: 'So it has to be settled close up.' },
  { d: 9, title: 'Dismantle', text: 'Cuts with no blade. The skyline takes the ones that miss.' },
  { d: 10, title: 'Ten Shadows: Mahoraga', text: 'The wheel turns once for everything it learns. It learns Infinity.' },
  { d: 8, title: 'Blue, then Red', text: 'One pulls the whole street in. The other pushes it away.' },
  { d: 9, title: 'Hollow Purple', text: 'Put them together and what is left is nothing.' },
  { d: 14, title: 'Domain Expansion', text: 'Unlimited Void and Malevolent Shrine, opened in the same breath.' },
  { d: 10, title: 'Dawn', text: 'Both still standing. Nothing is resolved.' }
];
const S = []; { let a = 0; for (const c of chapters) { S.push(a); a += c.d; } S.push(a); }
const BLUE = '#58c8ff', RED = '#ff3b3f', VIO = '#b56bff';

/* ---------- poses: joints in body units, facing +x ---------- */
const PO = {
  idle: { hp: [0, -94], ch: [2, -148], hd: [5, -178], hL: [-17, -88], hR: [19, -86], fL: [-13, 0], fR: [13, 0] },
  pocket: { hp: [0, -95], ch: [-3, -149], hd: [-1, -179], hL: [-15, -96], hR: [13, -95], fL: [-11, 0], fR: [14, 0] },
  walkA: { hp: [0, -92], ch: [5, -146], hd: [9, -176], hL: [22, -96], hR: [-18, -90], fL: [-30, -5], fR: [28, 0] },
  walkB: { hp: [0, -95], ch: [4, -149], hd: [8, -179], hL: [-18, -90], hR: [22, -96], fL: [26, 0], fR: [-26, -6] },
  dash: { hp: [0, -74], ch: [42, -112], hd: [66, -130], hL: [-34, -100], hR: [-18, -84], fL: [-74, -22], fR: [34, -8] },
  wind: { hp: [-8, -82], ch: [-6, -136], hd: [2, -166], hL: [34, -140], hR: [-50, -132], fL: [-46, 0], fR: [34, 0] },
  punch: { hp: [10, -80], ch: [34, -130], hd: [46, -158], hL: [4, -112], hR: [104, -138], fL: [-54, 0], fR: [46, 0] },
  kick: { hp: [2, -92], ch: [-28, -134], hd: [-34, -164], hL: [-62, -110], hR: [2, -118], fL: [-12, 0], fR: [92, -128] },
  low: { hp: [-4, -52], ch: [18, -96], hd: [32, -122], hL: [-26, -56], hR: [44, -70], fL: [-52, 0], fR: [40, 0] },
  guard: { hp: [-8, -84], ch: [-10, -136], hd: [-6, -164], hL: [18, -150], hR: [26, -132], fL: [-44, 0], fR: [26, 0] },
  recoil: { hp: [-14, -82], ch: [-46, -124], hd: [-64, -146], hL: [-10, -142], hR: [16, -112], fL: [-24, -4], fR: [40, -16] },
  air: { hp: [0, -96], ch: [14, -146], hd: [24, -174], hL: [-38, -156], hR: [50, -164], fL: [-34, -36], fR: [18, -58] },
  cast: { hp: [-2, -92], ch: [2, -146], hd: [8, -175], hL: [-16, -92], hR: [78, -152], fL: [-26, 0], fR: [22, 0] },
  both: { hp: [-4, -90], ch: [0, -144], hd: [4, -173], hL: [66, -166], hR: [74, -136], fL: [-34, 0], fR: [26, 0] },
  sweep: { hp: [2, -88], ch: [16, -140], hd: [26, -168], hL: [-30, -110], hR: [66, -196], fL: [-36, 0], fR: [32, 0] },
  call: { hp: [0, -92], ch: [-2, -146], hd: [0, -176], hL: [24, -132], hR: [30, -126], fL: [-24, 0], fR: [24, 0] },
  sign: { hp: [0, -94], ch: [0, -148], hd: [2, -178], hL: [15, -150], hR: [20, -158], fL: [-18, 0], fR: [18, 0] },
  spent: { hp: [-2, -88], ch: [12, -136], hd: [24, -161], hL: [-6, -76], hR: [30, -78], fL: [-20, 0], fR: [18, 0] }
};
const mix = (a, b, u) => { const o = {}; for (const k in a) o[k] = [lerp(a[k][0], b[k][0], u), lerp(a[k][1], b[k][1], u)]; return o; };
// keys: [time, x, y, pose, how long the move into this key takes]
const G = [[0, -960, 0, 'walkA'], [S[1], -960, 0, 'walkA'], [S[1] + 4.6, -250, 0, 'pocket', 4.6], [S[2] + 6, -250, 0, 'pocket'], [S[2] + 7.4, -250, 0, 'cast', .25], [S[3], -260, 0, 'low', .4],
  [S[3] + 1, -40, 0, 'punch', .3], [S[3] + 1.9, -30, 0, 'guard', .25], [S[3] + 2.7, 10, 0, 'kick', .28], [S[3] + 3.6, -90, 0, 'low', .3], [S[3] + 4.6, -20, -190, 'air', .5], [S[3] + 5.2, 40, -240, 'kick', .3], [S[3] + 6.4, -80, 0, 'low', .5], [S[3] + 7.3, -10, 0, 'wind', .3], [S[3] + 7.8, 20, 0, 'punch', .16], [S[3] + 9.4, -300, 0, 'idle', .8],
  [S[4] + 2, -300, 0, 'guard', .3], [S[4] + 6.4, -330, 0, 'guard'], [S[4] + 8, -330, 0, 'idle', .6], [S[5] + 6, -330, 0, 'idle'], [S[5] + 6.5, -340, 0, 'guard', .3], [S[5] + 7.25, -520, 0, 'recoil', .35], [S[5] + 9.2, -520, 0, 'low', .8],
  [S[6] + 1, -500, 0, 'cast', .4], [S[6] + 4, -500, 0, 'cast'], [S[6] + 5, -480, 0, 'both', .4], [S[7] + 4.1, -480, 0, 'both'], [S[7] + 4.4, -490, 0, 'cast', .16], [S[7] + 8, -480, 0, 'idle', .8], [S[8] + 1.2, -300, 0, 'sign', .8], [S[8] + 12.6, -300, 0, 'sign'], [S[9] + 1, -290, 0, 'spent', .8], [S[10], -290, 0, 'spent']];
const K = [[0, 980, 0, 'walkB'], [S[1], 980, 0, 'walkB'], [S[1] + 5, 260, 0, 'idle', 5], [S[2] + 1, 260, 0, 'low', .4], [S[2] + 1.7, -70, 0, 'dash', .55], [S[2] + 2, -112, 0, 'punch', .25], [S[2] + 7.3, -118, 0, 'punch'], [S[2] + 7.8, 160, 0, 'recoil', .35], [S[3], 170, 0, 'low', .3],
  [S[3] + 1, 74, 0, 'guard', .3], [S[3] + 1.9, 72, 0, 'punch', .22], [S[3] + 2.7, 120, 0, 'recoil', .25], [S[3] + 3.6, 40, 0, 'kick', .35], [S[3] + 4.6, 110, -150, 'air', .5], [S[3] + 5.2, 140, -220, 'guard', .3], [S[3] + 6.4, 150, 0, 'low', .5], [S[3] + 7.3, 110, 0, 'wind', .3], [S[3] + 7.8, 128, 0, 'punch', .16], [S[3] + 9.4, 330, 0, 'idle', .8],
  [S[4] + 1, 330, 0, 'wind', .3], [S[4] + 1.25, 330, 0, 'sweep', .12], [S[4] + 2.6, 330, 0, 'wind', .4], [S[4] + 2.85, 330, 0, 'sweep', .12], [S[4] + 4.2, 330, 0, 'wind', .4], [S[4] + 4.45, 330, 0, 'sweep', .12], [S[4] + 8, 340, 0, 'idle', .7], [S[5] + 1, 360, 0, 'call', .5], [S[6], 400, 0, 'call'], [S[6] + 1.6, 380, 0, 'guard', .5], [S[6] + 4.2, 390, 0, 'guard'], [S[6] + 4.5, 520, 0, 'recoil', .3], [S[7] + 3.6, 520, 0, 'low', .8],
  [S[7] + 5, 500, -560, 'air', .7], [S[7] + 6, 470, -600, 'air'], [S[7] + 7, 420, 0, 'low', .8], [S[8] + 1.2, 300, 0, 'sign', .9], [S[8] + 12.6, 300, 0, 'sign'], [S[9] + 1, 290, 0, 'spent', .8], [S[10], 290, 0, 'spent']];
function actor(keys, t) {
  let i = keys.length - 1; while (i > 0 && t < keys[i][0]) i--; const a = keys[i], b = keys[i + 1]; if (!b) return { x: a[1], y: a[2], p: PO[a[3]] };
  const d = b[4] ?? 0, u = d ? clamp((t - (b[0] - d)) / d) : t >= b[0] ? 1 : (t - a[0]) / (b[0] - a[0]), e = d ? (d < .7 ? out(u) : u) : u, x = lerp(a[1], b[1], e), y = lerp(a[2], b[2], d ? u * u * (3 - 2 * u) : e);
  let p = mix(PO[a[3]], PO[b[3]], d ? out(u * 1.15) : st(0, 1, u)); if (d >= 4) { const w = (x + 1000) / 46; p = mix(PO.walkA, PO.walkB, .5 + .5 * sin(w)); p = mix(p, PO[b[3]], st(.93, 1, u)); } return { x, y, p };
}

/* ---------- the moments that shake the frame ---------- */
const HITS = [[S[2] + 2, .5, -30, -140], [S[2] + 7.45, 1.3, -60, -140], [S[3] + 1, 1, 20, -138], [S[3] + 1.9, .9, 15, -135], [S[3] + 2.7, 1.1, 90, -120], [S[3] + 3.6, .9, -20, -110], [S[3] + 5.2, 1.2, 105, -330], [S[3] + 6.4, .7, 40, 0], [S[3] + 7.8, 1.9, 74, -138], [S[4] + 1.3, .8, -200, -200], [S[4] + 2.9, .9, -200, -260], [S[4] + 4.5, 1.2, -200, -200], [S[5] + 7, 2, -380, -120], [S[6] + 4.4, 1.8, -330, -200], [S[7] + 4.4, 2.4, -380, -230], [S[8] + 4.2, 2, 0, -200], [S[8] + 12.6, 2.4, 0, -200]];
const SLASH = []; [[1.25, 5], [2.85, 6], [4.45, 9]].forEach(([o, n], w) => { for (let k = 0; k < n; k++) { const h = w * 20 + k, y = -120 - 420 * H(h), a = (H(h + 9) - .5) * .9; SLASH.push([S[4] + o + k * .07, lerp(250, 60, H(h + 3)), y, a]); } });

/* ---------- city ---------- */
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = max(1, w | 0); c.height = max(1, h | 0); return c; };
const Q = 2, towers = [];
// value noise on a canvas: cloud, grime, asphalt
function grain(size, oct, seed, f) { const c = mk(size, size), g = c.getContext('2d'), im = g.createImageData(size, size), hs = (i, j, n) => H((i % n) + (j % n) * 57.3 + n * 3.1 + seed); for (let y = 0; y < size; y++) for (let X = 0; X < size; X++) { let v = 0, a = .5; for (const n of oct) { const u = X / size * n, w = y / size * n, i = floor(u), j = floor(w), p = st(0, 1, u - i), q = st(0, 1, w - j); v += a * lerp(lerp(hs(i, j, n), hs(i + 1, j, n), p), lerp(hs(i, j + 1, n), hs(i + 1, j + 1, n), p), q); a *= .55; } im.data.set(f(v, X / size, y / size), (y * size + X) * 4); } g.putImageData(im, 0, 0); return c; }
const GRIME = grain(256, [3, 7, 15, 40, 90], 4, v => [4, 5, 18, 255 * clamp((v - .42) * 1.5)]);
const CLOUD = grain(512, [2, 5, 11, 23, 47], 9, (v, X, y) => { const e = st(0, .3, y) * st(1, .6, y), a = clamp((v - .4) * 3.2) * e, l = 40 + 95 * clamp((v - .4) * 2.4) * (1.15 - y); return [l * .82, l * .84, l * 1.35, 235 * a * st(0, .22, X) * st(1, .78, X)]; });
const ROAD = grain(256, [9, 33, 71, 128], 21, v => { const l = v > .5 ? 200 : 0; return [l, l, l + 20, 255 * clamp(abs(v - .5) * .9)]; });
const MOON = grain(512, [3, 6, 13, 29, 61, 120], 33, (v, X, y) => { const dx = X * 2 - 1, dy = y * 2 - 1, d = hypot(dx, dy); if (d > 1) return [0, 0, 0, 0]; let m = 0; for (const [a, b, w] of [[-.34, -.3, .34], [.12, -.34, .24], [.36, -.08, .22], [-.5, .1, .4], [-.2, .42, .22], [.55, -.35, .13]]) m = max(m, st(w * 1.25, w * .5, hypot(dx - a, dy - b) + (v - .45) * .34)); let l = 226 - 96 * m + (v - .46) * 95; for (const [a, b, w] of [[-.1, .72, .07], [.3, .5, .05], [-.42, -.02, .035]]) { const q = hypot(dx - a, dy - b); l += 34 * st(w * 1.4, w, q) * st(w * .5, w, q) + 20 * st(w * 6, 0, q) * abs(sin(atan2(dy - b, dx - a) * 7)); } l *= .6 + .4 * sqrt(max(0, 1 - d * d * .96)); return [l, l * .975, l * .93, 255 * st(1, .985, d)]; });
function tower(w, h, n, near) {
  const c = mk(w * Q, (h + 60) * Q), x = c.getContext('2d'); x.scale(Q, Q); x.translate(0, 60); const r = k => H(n * 31.7 + k), wall = near ? [[24, 27, 52], [34, 31, 50], [20, 30, 50], [38, 34, 46]][floor(r(20) * 4)] : [46, 52, 98], rgb = (k, a = 1) => `rgba(${wall.map(v => v * k | 0)},${a})`;
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, rgb(.8)); g.addColorStop(1, rgb(1.5)); x.fillStyle = g; x.fillRect(0, 0, w, h);
  // plant: tanks, ducts, rails, masts
  x.fillStyle = rgb(.62); x.fillRect(w * .16, -16, w * .32, 17); x.fillRect(w * .2, -22, w * .12, 7); for (let k = 0; k < 4; k++) x.fillRect(w * (.54 + k * .09), -7 - 4 * r(30 + k), w * .06, 12); if (r(2) > .5) { x.fillRect(w * .64, -26, 17, 16); x.fillRect(w * .64 + 2, -11, 2, 12); x.fillRect(w * .64 + 13, -11, 2, 12); } if (r(1) > .45) { x.fillRect(w * .8, -54, 1.8, 55); x.fillRect(w * .8 - 5, -40, 12, 1.2); x.fillRect(w * .8 - 3, -32, 8, 1.2); } x.fillRect(0, -4.5, w, .8); for (let k = 0; k <= w; k += 7) x.fillRect(k, -4.5, .7, 5);
  const side = w * (.24 + .12 * r(11)), glass = r(5) > .62, rh = r(4) > .5 ? 12 : 15, bay = glass ? 7 : r(3) > .5 ? 9.5 : 13; let k = 0;
  for (let yy = 10; yy < h - 30; yy += rh) {
    const office = H(n + yy * 1.3) > .78, dim = .5 + .5 * H(yy + n * 2); x.fillStyle = 'rgba(0,0,0,.26)'; x.fillRect(0, yy + rh * .62, w, 1); x.fillStyle = 'rgba(255,255,255,.045)'; x.fillRect(0, yy + rh * .62 + 1, w, .8);
    for (let xx = 4; xx < w - bay; xx += bay) {
      const v = H(n * 9.1 + k++ * 1.7), ww = bay - (glass ? 1 : 3.6), hh = rh * (glass ? .74 : .5), on = v < (office ? .7 : near ? .1 : .16), sh = xx < side ? .5 : 1;
      x.fillStyle = `rgba(${near ? '9,12,32' : '30,35,80'},${.75 * sh + .2})`; x.fillRect(xx, yy, ww, hh); x.fillStyle = `rgba(120,140,210,${.1 * sh})`; x.fillRect(xx, yy, ww, hh * .3);
      if (on) { const warm = office ? r(12) > .4 : v < .06, col = warm ? '255,206,146' : '196,222,255', a = (.35 + .55 * H(v * 999)) * sh * dim * (near ? 1 : .5); const q = x.createLinearGradient(0, yy, 0, yy + hh); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},${a * .45})`); x.fillStyle = q; x.fillRect(xx, yy, ww, hh); if (v * 37 % 1 > .6) { x.fillStyle = 'rgba(10,10,30,.5)'; x.fillRect(xx + ww * H(v * 77) * .7, yy, ww * .3, hh); } }
    }
  }
  x.fillStyle = 'rgba(3,4,18,.34)'; x.fillRect(0, 0, side, h); x.fillStyle = 'rgba(170,180,255,.16)'; x.fillRect(side, 0, 1, h); x.fillStyle = 'rgba(190,190,255,.22)'; x.fillRect(0, 0, w, 1.2);
  x.globalAlpha = near ? .5 : .25; for (let yy = 0; yy < h; yy += 256) x.drawImage(GRIME, n * 13 % 90, 0, 128, 256, 0, yy, w, min(256, h)); x.globalAlpha = 1; x.clearRect(0, h, w, 60);
  if (near && r(6) > .35) { const col = ['#ff4f7b', '#39d5ff', '#ffc53d', '#7dffb0', '#ff7a3c'][floor(r(7) * 5)], sx = r(8) > .5 ? w - 22 : 5, sh = h * .3, sy = h * (.3 + .3 * r(9)); x.save(); x.shadowColor = col; x.shadowBlur = 26; x.fillStyle = '#0a0c20'; x.fillRect(sx, sy, 16, sh); x.shadowBlur = 9; x.strokeStyle = col; x.lineWidth = .9; x.strokeRect(sx + 1, sy + 1, 14, sh - 2); x.fillStyle = col; for (let q = 0; q < sh - 16; q += 15) { x.fillRect(sx + 4, sy + 5 + q, 8, 1.5); x.fillRect(sx + 4 + 6 * H(q + n), sy + 6 + q, 1.6, 8); x.fillRect(sx + 4, sy + 9 + q + 3 * H(q * 2 + n), 8, 1.3); } x.restore(); }
  if (near && r(10) > .62) { const bw = w * .78, bh = 56, by = h * .5, X = w * .11; x.save(); x.shadowColor = '#a86bff'; x.shadowBlur = 40; const q = x.createLinearGradient(0, by, bw, by + bh); q.addColorStop(0, '#1d3fae'); q.addColorStop(.5, '#8b3ac0'); q.addColorStop(1, '#d0644a'); x.fillStyle = q; x.fillRect(X, by, bw, bh); x.shadowBlur = 0; x.beginPath(); x.rect(X, by, bw, bh); x.clip(); x.fillStyle = 'rgba(255,240,250,.75)'; for (let e = 0; e < 7; e++) x.fillRect(X + 6 + H(e + n) * bw * .5, by + 7 + e * 6.6, bw * (.12 + .3 * H(e * 3 + n)), e ? 1.8 : 4.5); x.beginPath(); x.arc(X + bw * .8, by + 26, 13, 0, TAU); x.fill(); x.fillStyle = 'rgba(0,0,20,.28)'; for (let e = 0; e < bh; e += 2.2) x.fillRect(X, by + e, bw, .8); x.restore(); }
  return c;
}
{ let x = -1500, n = 0; while (x < 1500) { const w = 95 + 90 * H(n + 40), h = 250 + 330 * H(n * 3 + 2) * (abs(x + 60) < 230 ? .45 : 1); towers.push({ x, w, h, c: tower(w, h, n + 1, true) }); x += w + (H(n) > .75 ? 26 : 5); n++; } }
const farT = []; { let x = -1700, n = 100; while (x < 1700) { const w = 70 + 80 * H(n), h = 330 + 330 * H(n * 2.3); farT.push({ x, w, h, c: tower(w, h, n, false) }); x += w + 3; n++; } }
// Dismantle: which tower, when, how high, what slope
const CUT = {}; SLASH.forEach(([t0, , y, a], k) => { const px = [-520, -320, 420, 620, -700, 780, 150, -160, 900, -900][k % 10], i = towers.findIndex(b => px >= b.x && px < b.x + b.w); if (i >= 0 && !CUT[i]) { const b = towers[i], c = clamp(b.h * (.45 + .35 * H(k + 60)), 120, b.h - 60); CUT[i] = { t: t0 + .12, c, a: a || .2 }; } });

let cv = mk(2, 2), x = cv.getContext('2d'), mid = mk(2, 2), m = mid.getContext('2d'), W = 2, Hh = 2, base = 1;

const hole = t => { const o = t - (S[7] + 4.4); if (o < 0) return null; return { from: -300, x: -380 + 2400 * (o < 1.6 ? (o / 1.6) ** 1.25 : 1.2), r: 60 + 130 * st(0, .7, o), y: -230, o }; };
function drawTowers(c, list, t, cam, p, gy, cuts) {
  const s = base * (1 + (cam.z - 1) * p), ox = W / 2 - cam.x * s * p;
  list.forEach((b, i) => {
    const X = ox + b.x * s, w = b.w * s; if (X > W + 60 * s || X + w < -60 * s) return; const cut = cuts && CUT[i], top = gy - b.h * s;
    if (!cut || t < cut.t) return c.drawImage(b.c, X, top - 60 * s, w, (b.h + 60) * s);
    const o = t - cut.t, yl = gy - (cut.c - cut.a * b.w / 2) * s, yr = gy - (cut.c + cut.a * b.w / 2) * s, dir = cut.a > 0 ? -1 : 1, L = hypot(w, yl - yr), ux = w / L * dir, uy = (yr - yl) / L * dir;
    c.save(); c.beginPath(); c.moveTo(X, yl); c.lineTo(X + w, yr); c.lineTo(X + w, gy + 2); c.lineTo(X, gy + 2); c.clip(); c.drawImage(b.c, X, top - 60 * s, w, (b.h + 60) * s); c.restore();
    c.strokeStyle = `rgba(255,${140 - 60 * min(1, o)},${120 - 80 * min(1, o)},${.2 + .8 * exp(-o * .7)})`; c.lineWidth = 2.4 * s; c.beginPath(); c.moveTo(X, yl); c.lineTo(X + w, yr); c.stroke();
    const e = max(0, o - .25), sl = 26 * e * e * s * 2, fall = max(0, e - 1.1), dy = 190 * fall * fall * s; if (sl > 900 * s || e > 3.4) return;
    c.save(); c.translate(ux * sl, uy * sl + dy); c.translate(X + w / 2, (yl + yr) / 2); c.rotate(dir * fall * .3); c.translate(-X - w / 2, -(yl + yr) / 2); c.beginPath(); c.moveTo(X - 9 * s, yl); c.lineTo(X + w + 9 * s, yr); c.lineTo(X + w + 9 * s, top - 70 * s); c.lineTo(X - 9 * s, top - 70 * s); c.clip(); c.globalAlpha = 1 - st(2.5, 3.4, e); c.drawImage(b.c, X, top - 60 * s, w, (b.h + 60) * s); c.restore();
  });
}

/* ---------- figures ---------- */
function ik(a, b, l1, l2, bend) { let dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy) || 1; const k = min(d, l1 + l2 - .5), c = (l1 * l1 + k * k - l2 * l2) / (2 * k), h = sqrt(max(0, l1 * l1 - c * c)) * bend; return [a[0] + dx / d * c - dy / d * h, a[1] + dy / d * c + dx / d * h]; }
function cap(L, a, b, r1, r2) { const p = new Path2D(), d = atan2(b[1] - a[1], b[0] - a[0]); p.arc(a[0], a[1], r1, d + PI / 2, d - PI / 2); p.arc(b[0], b[1], r2, d - PI / 2, d + PI / 2); p.closePath(); L.push(p); }
function poly(L, pts, curve) { const p = new Path2D(); if (curve) { const n = pts.length, md = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; let q = md(pts[n - 1], pts[0]); p.moveTo(...q); for (let i = 0; i < n; i++) { q = md(pts[i], pts[(i + 1) % n]); p.quadraticCurveTo(...pts[i], ...q); } } else pts.forEach((q, i) => i ? p.lineTo(...q) : p.moveTo(...q)); p.closePath(); L.push(p); }
function paint(c, L, rim, body, w, lx = -1.6, ly = .8) {
  if (typeof body === 'object') { const g = c.createLinearGradient(-46, -60, 46, -110); body.forEach((v, i) => g.addColorStop(i / (body.length - 1), v)); body = g; } c.fillStyle = c.strokeStyle = rim; c.lineWidth = w; c.lineJoin = 'round'; for (const p of L) { c.stroke(p); c.fill(p); } c.save(); c.translate(lx, ly); c.fillStyle = body; for (const p of L) c.fill(p); c.restore(); }
function person(c, who, a, t, face, rimA = 1, wind = 1) {
  const p = a.p, goj = who === 'g', rim = goj ? `rgba(110,206,255,${rimA})` : `rgba(255,66,62,${rimA})`, body = goj ? ['#05070f', '#0b1230', '#26407a'] : ['#0a0306', '#210a12', '#6a1f24'], L = [], br = sin(t * 1.9 + (goj ? 0 : 2)) * 1.3;
  c.save(); c.translate(a.x, a.y); c.scale(face * 1.12, 1.12);
  const { hp, hL, hR, fL, fR } = p, ch = [p.ch[0], p.ch[1] + br], hd = [p.hd[0], p.hd[1] + br], nx = ch[0] - hp[0], ny = ch[1] - hp[1], nl = hypot(nx, ny), sx = -ny / nl, sy = nx / nl;
  const sh = s => [ch[0] + sx * s, ch[1] + sy * s], wv = k => (sin(t * 5 + k) * 3 + sin(t * 8.3 + k * 2) * 1.6) * wind;
  const shB = sh(-13), shF = sh(13), kL = ik(hp, fL, 49, 49, -1), kR = ik(hp, fR, 49, 49, -1), eL = ik(shB, hL, 34, 33, 1), eR = ik(shF, hR, 34, 33, 1);
  const fist = (e, h) => { const l = hypot(h[0] - e[0], h[1] - e[1]) || 1, d = [(h[0] - e[0]) / l, (h[1] - e[1]) / l]; cap(L, h, [h[0] + d[0] * 6, h[1] + d[1] * 6], 5.4, 4.4); }; fist(eL, hL); fist(eR, hR);
  if (goj) {
    cap(L, shB, eL, 9.6, 7.8); cap(L, eL, hL, 7.8, 5);
    cap(L, hp, kL, 13.4, 9.6); cap(L, kL, fL, 9.4, 5.4); cap(L, hp, kR, 13.4, 9.6); cap(L, kR, fR, 9.4, 5.4); cap(L, fL, [fL[0] + 10, fL[1] - 1], 4.6, 3.2); cap(L, fR, [fR[0] + 10, fR[1] - 1], 4.6, 3.2);
    poly(L, [sh(-19), sh(17), [hp[0] + 13, hp[1] - 6], [hp[0] + 15 + wv(0) * .4, hp[1] + 13], [hp[0] - 15 + wv(1), hp[1] + 15], [hp[0] - 12, hp[1] - 8]], false);
    poly(L, [sh(-11), [hd[0] - 10, hd[1] + 10], [hd[0] + 9, hd[1] + 11], sh(12)], false);
    cap(L, shF, eR, 9.8, 8); cap(L, eR, hR, 8, 5); cap(L, [hd[0], hd[1] + 4], [hd[0] + 1, hd[1] - 3], 10, 11);
  } else {
    const hem = (f, k, s) => [f[0] + s, f[1] - 4 + wv(k) * .5];
    poly(L, [[hp[0] - 12, hp[1] - 6], [hp[0] + 6, hp[1] - 4], kL, hem(fL, 0, 15), hem(fL, 1, -17), [kL[0] - 17, kL[1]]], false); poly(L, [[hp[0] - 7, hp[1] - 4], [hp[0] + 14, hp[1] - 6], [kR[0] + 17, kR[1]], hem(fR, 2, 18), hem(fR, 3, -15), kR], false);
    cap(L, hp, kL, 14, 13); cap(L, kL, fL, 13, 9); cap(L, hp, kR, 14, 13); cap(L, kR, fR, 13, 9); cap(L, fL, [fL[0] + 11, fL[1] - 1], 4.6, 3.4); cap(L, fR, [fR[0] + 11, fR[1] - 1], 4.6, 3.4);
    const sleeve = (e, h, k) => poly(L, [e, h, [h[0] - 6 + wv(k), h[1] + 25], [(e[0] + h[0]) / 2 - 8 + wv(k + 1), max(e[1], h[1]) + 27], [e[0] - 7, e[1] + 12]], false);
    cap(L, shB, eL, 11, 10); cap(L, eL, hL, 9, 5); sleeve(eL, hL, 1);
    poly(L, [sh(-23), sh(21), [hp[0] + 18, hp[1] - 4], [hp[0] + 17, hp[1] + 10], [hp[0] - 17, hp[1] + 12], [hp[0] - 17, hp[1] - 6]], false);
    poly(L, [[hd[0] - 6, hd[1] + 12], [ch[0] - 8, ch[1] + 2], [ch[0] - 25 + wv(2), ch[1] + 24 + wv(4)], [ch[0] - 47 + wv(5) * 2, ch[1] + 56 + wv(6) * 2], [ch[0] - 36 + wv(3), ch[1] + 18 + wv(5)], [ch[0] - 17, ch[1] - 9]], true);
    cap(L, shF, eR, 11, 10); cap(L, eR, hR, 9, 5.4); sleeve(eR, hR, 4); cap(L, [hd[0], hd[1] + 4], [hd[0] + 1, hd[1] - 3], 10.5, 11.5);
  }
  paint(c, L, rim, body, 2.6);
  // seams and folds, in the light that catches them
  c.strokeStyle = rim; c.lineCap = 'round'; const seam = (a, w, pts) => { c.globalAlpha = a * rimA; c.lineWidth = w; c.beginPath(); pts.forEach((q, i) => i ? c.quadraticCurveTo((pts[i - 1][0] + q[0]) / 2 + (i % 2 ? 2 : -2), (pts[i - 1][1] + q[1]) / 2, ...q) : c.moveTo(...q)); c.stroke(); };
  if (goj) { seam(.55, 1.1, [[hd[0] - 8, hd[1] + 14], [hd[0] + 9, hd[1] + 15]]); seam(.42, 1, [[hd[0] + 6, hd[1] + 15], [ch[0] + 7, ch[1] + 20], [hp[0] + 6, hp[1] + 10]]); seam(.3, .9, [sh(-6), [hp[0] - 5, hp[1] - 14]]); seam(.5, 1, [[hp[0] - 13, hp[1] + 11], [hp[0] + 13, hp[1] + 9]]); seam(.32, .9, [hp, kR, fR]); seam(.35, 1, [[eR[0] - 5, eR[1] - 3], [eR[0] + 5, eR[1] + 5]]); }
  else { seam(.6, 1.3, [sh(-13), [ch[0] + 7, ch[1] + 25], [hp[0] + 12, hp[1] - 8]]); seam(.6, 1.3, [sh(13), [ch[0] + 1, ch[1] + 23]]); seam(.7, 1.6, [[hp[0] - 17, hp[1] - 9], [hp[0] + 18, hp[1] - 7]]); seam(.7, 1.6, [[hp[0] - 17, hp[1] + 3], [hp[0] + 18, hp[1] + 4]]); seam(.34, 1, [[hp[0] - 5, hp[1] + 12], kL, [fL[0] - 5, fL[1] - 8]]); seam(.34, 1, [[hp[0] + 7, hp[1] + 12], kR, [fR[0] + 5, fR[1] - 8]]); seam(.3, 1, [[hp[0] + 1, hp[1] + 12], [(kL[0] + kR[0]) / 2, (kL[1] + kR[1]) / 2 + 12]]); }
  c.globalAlpha = 1;
  const spikes = goj ? [[-13, 1], [-23, -7], [-14, -8], [-23, -20], [-10, -15], [-11, -31], [-2, -18], [4, -33], [7, -17], [18, -27], [13, -11], [19, -12], [13, -4], [6, -8], [-4, -7]] : [[-12, 3], [-21, 0], [-14, -6], [-24, -13], [-12, -12], [-15, -24], [-5, -16], [-1, -27], [4, -16], [13, -23], [11, -11], [17, -9], [11, -4], [2, -8]];
  c.save(); c.translate(hd[0], hd[1]); const hr = []; poly(hr, spikes.map(([a, b], i) => [a + (i % 2 ? wv(i) * .35 : 0), b]), false); c.fillStyle = goj ? '#eef7ff' : '#ff9a90'; c.globalAlpha = .35 + .65 * rimA; c.fill(hr[0]); c.globalAlpha = 1;
  c.fillStyle = goj ? '#bff1ff' : '#ffb3a3'; c.fillRect(6.4, -2.6, 4.6, 1.9); if (!goj) c.fillRect(6.8, 1.4, 3.6, 1.4); c.restore(); c.restore();
}
function giant(c, X, Y, t, rise, swing) {
  c.save(); c.beginPath(); c.rect(X - 700, -1400, 1400, 1400 + 4); c.clip(); c.translate(X, Y + (1 - rise) * 640); c.scale(-2.9, 2.9); const L = [], b = sin(t * 1.3) * 1.4, sw = swing;
  const hp = [0, -88], ch = [lerp(4, 26, sw), -146 + b], hd = [lerp(12, 40, sw), -176 + b], hR = [lerp(44, 96, sw), lerp(-214, -46, sw)], hL = [lerp(-46, -30, sw), lerp(-84, -120, sw)], fL = [-34, 0], fR = [36, 0], kL = ik(hp, fL, 47, 47, -1), kR = ik(hp, fR, 47, 47, -1), sB = [ch[0] - 26, ch[1] + 2], sF = [ch[0] + 24, ch[1] + 2], eL = ik(sB, hL, 40, 38, 1), eR = ik(sF, hR, 40, 38, 1);
  cap(L, sB, eL, 14, 10); cap(L, eL, hL, 11, 7); cap(L, hp, kL, 17, 12); cap(L, kL, fL, 12, 8); cap(L, hp, kR, 17, 12); cap(L, kR, fR, 12, 8); cap(L, fL, [-20, -1], 7, 5); cap(L, fR, [50, -1], 7, 5);
  poly(L, [[ch[0] - 34, ch[1] - 6], [ch[0] - 10, ch[1] - 18], [ch[0] + 12, ch[1] - 18], [ch[0] + 33, ch[1] - 5], [hp[0] + 18, hp[1] - 8], [hp[0] + 20, hp[1] + 8], [hp[0] - 20, hp[1] + 8], [hp[0] - 17, hp[1] - 10]], true);
  poly(L, [[hp[0] - 20, hp[1] - 4], [hp[0] + 20, hp[1] - 4], [hp[0] + 16 + sin(t * 3) * 3, hp[1] + 50], [hp[0] + sin(t * 3 + 1) * 4, hp[1] + 38], [hp[0] - 15 + sin(t * 3 + 2) * 3, hp[1] + 54]], false);
  cap(L, [hd[0] - 4, hd[1] + 12], hd, 10, 12); cap(L, sF, eR, 14, 10); cap(L, eR, hR, 11, 7);
  for (const [a, l, w] of [[-2.5, 38, 7], [-2.95, 34, 6], [2.85, 27, 5]]) poly(L, [[hd[0] - 4, hd[1] - w], [hd[0] + cos(a) * l * .6, hd[1] + sin(a) * l * .6 - w], [hd[0] + cos(a) * l, hd[1] + sin(a) * l], [hd[0] - 4, hd[1] + w * .6]], true);
  const bd = atan2(hR[1] - eR[1], hR[0] - eR[0]), bx = cos(bd), by = sin(bd); poly(L, [[hR[0] - by * 5, hR[1] + bx * 5], [hR[0] + bx * 58 - by * 7, hR[1] + by * 58 + bx * 7], [hR[0] + bx * 76, hR[1] + by * 76], [hR[0] + bx * 50 + by * 3, hR[1] + by * 50 - bx * 3], [hR[0] + by * 5, hR[1] - bx * 5]], false);
  paint(c, L, '#d9cfff', ['#0d0a1f', '#1b1538', '#4a3f7e'], 1.7, -1, .5);
  c.strokeStyle = 'rgba(200,188,255,.4)'; c.lineWidth = .9; c.lineCap = 'round'; { const X = u => lerp(hp[0], ch[0], u), Y = u => lerp(hp[1], ch[1], u); c.beginPath(); c.moveTo(X(1), Y(1) - 8); c.quadraticCurveTo(X(.5) + 3, Y(.5), X(.05), Y(.05)); c.moveTo(X(.75) - 25, Y(.75) - 4); c.quadraticCurveTo(X(.6) - 12, Y(.6) + 5, X(.68), Y(.68)); c.quadraticCurveTo(X(.6) + 13, Y(.6) + 5, X(.75) + 25, Y(.75) - 4); for (const u of [.2, .36, .5]) { c.moveTo(X(u) - 11, Y(u) - 1); c.quadraticCurveTo(X(u) - 5, Y(u) + 3, X(u), Y(u)); c.quadraticCurveTo(X(u) + 5, Y(u) + 3, X(u) + 11, Y(u) - 1); } c.moveTo(sB[0] - 9, sB[1] + 8); c.quadraticCurveTo(sB[0] + 2, sB[1] + 16, sB[0] + 9, sB[1] + 9); c.moveTo(sF[0] - 9, sF[1] + 9); c.quadraticCurveTo(sF[0] + 2, sF[1] + 16, sF[0] + 10, sF[1] + 7); for (const [a, b] of [[eL, hL], [eR, hR], [kL, fL], [kR, fR]]) { c.moveTo(lerp(a[0], b[0], .1) + 3, lerp(a[1], b[1], .1)); c.quadraticCurveTo(lerp(a[0], b[0], .4) + 5, lerp(a[1], b[1], .4), lerp(a[0], b[0], .75) + 1, lerp(a[1], b[1], .75)); } c.stroke(); }
  // the wheel: eight handles, turning in steps
  const o = t - S[5], ticks = [2.6, 3.6, 4.6, 5.6].reduce((s, k) => s + out((o - k) / .22), 0); c.save(); c.translate(hd[0] - 2, hd[1] - 46); c.rotate(ticks * PI / 4); c.strokeStyle = '#fff4d0'; c.lineWidth = 2.6; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.moveTo(7, 0); c.arc(0, 0, 7, 0, TAU); for (let k = 0; k < 8; k++) { const a = k * PI / 4; c.moveTo(cos(a) * 7, sin(a) * 7); c.lineTo(cos(a) * 27, sin(a) * 27); } c.stroke(); c.restore(); c.restore();
}
function orb(c, X, Y, r, core, col, t) { const g = c.createRadialGradient(X, Y, 0, X, Y, r * 3.2); g.addColorStop(0, '#fff'); g.addColorStop(.18, core); g.addColorStop(.32, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(X, Y, r * 3.2, 0, TAU); c.fill(); c.strokeStyle = core; for (let k = 0; k < 5; k++) { c.globalAlpha = .7; c.lineWidth = r * .045; c.beginPath(); c.ellipse(X, Y, r * (1.25 + .16 * k), r * (.3 + .1 * k), t * (1.6 + k * .4) + k * 1.3, 0, TAU * (.35 + .1 * k)); c.stroke(); } c.restore(); }

/* ---------- domains ---------- */
function voidDomain(t, fx, gy, s) {
  let g = x.createRadialGradient(fx, gy - 190 * s, 0, fx, gy - 190 * s, 900 * s); g.addColorStop(0, '#eaf7ff'); g.addColorStop(.07, '#8ed2ff'); g.addColorStop(.2, '#2a5fe0'); g.addColorStop(.5, '#12205f'); g.addColorStop(1, '#050716'); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
  x.save(); x.translate(fx, gy - 190 * s); x.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 420; k++) { const a = H(k) * TAU, z = (H(k + 500) + t * .035 * (1 + H(k + 9))) % 1, r = 60 * s + z * z * 1150 * s, q = (.5 + 2.4 * H(k + 77)) * s * (.4 + z); x.fillStyle = `rgba(${190 + 60 * H(k)},225,255,${z * .95})`; x.fillRect(cos(a) * r, sin(a) * r, q, q); if (k % 7 === 0) { x.strokeStyle = `rgba(170,215,255,${.32 * z})`; x.lineWidth = s; x.beginPath(); x.moveTo(cos(a) * r, sin(a) * r); x.lineTo(cos(a) * r * (1.12 + .3 * z), sin(a) * r * (1.12 + .3 * z)); x.stroke(); } }
  x.rotate(-.32); for (let k = 0; k < 34; k++) { const r = (165 + k * 9.5 + 5 * sin(t * .7 + k)) * s, a0 = t * (.9 - k * .018) + H(k) * TAU; x.strokeStyle = `rgba(${210 - k * 3},${235 - k * 2},255,${.62 - k * .015})`; x.lineWidth = (k % 5 ? 1.3 : 4.2) * s; x.beginPath(); x.ellipse(0, 0, r, r * .25, 0, a0, a0 + PI * (1.1 + .7 * H(k + 5))); x.stroke(); }
  x.restore();
  x.fillStyle = '#040612'; x.beginPath(); x.ellipse(fx, gy - 190 * s, 104 * s, 104 * s, 0, 0, TAU); x.fill(); x.strokeStyle = '#f2fbff'; x.lineWidth = 5 * s; x.stroke();
}
function shrineDomain(t, fx, gy, s) {
  let g = x.createLinearGradient(0, gy - 700 * s, 0, gy); g.addColorStop(0, '#1b0308'); g.addColorStop(.55, '#6d0a13'); g.addColorStop(1, '#ff5a35'); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
  x.save(); x.translate(fx + 70 * s, gy); x.scale(s * 1.22, s * 1.22); x.fillStyle = 'rgba(255,190,130,.9)'; x.beginPath(); x.arc(0, -300, 150, 0, TAU); x.fill();
  const roof = (y, w, h, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(-w, y - h * .55); x.quadraticCurveTo(-w * .62, y - h * .05, -w * .34, y - h * .42); x.quadraticCurveTo(0, y - h * 1.5, w * .34, y - h * .42); x.quadraticCurveTo(w * .62, y - h * .05, w, y - h * .55); x.quadraticCurveTo(w * .7, y + h * .34, 0, y + h * .1); x.quadraticCurveTo(-w * .7, y + h * .34, -w, y - h * .55); x.fill(); };
  const D = '#16040a', E = '#2a0710'; x.fillStyle = E; x.fillRect(-128, -270, 256, 270); for (const px of [-150, -96, 78, 132]) { x.fillStyle = D; x.fillRect(px, -262, 18, 262); }
  x.fillStyle = '#090204'; x.beginPath(); x.ellipse(0, -112, 66, 84, 0, 0, TAU); x.fill(); x.fillStyle = '#f3d9c0'; for (let k = 0; k < 11; k++) { const a = PI + k / 10 * PI, b = k / 10 * PI; x.beginPath(); x.moveTo(cos(a) * 66 - 7, -112 + sin(a) * 84); x.lineTo(cos(a) * 66 + 7, -112 + sin(a) * 84); x.lineTo(cos(a) * 44, -112 + sin(a) * 52); x.fill(); x.beginPath(); x.moveTo(cos(b) * 66 - 7, -112 + sin(b) * 84); x.lineTo(cos(b) * 66 + 7, -112 + sin(b) * 84); x.lineTo(cos(b) * 44, -112 + sin(b) * 56); x.fill(); }
  roof(-262, 262, 74, D); x.fillStyle = E; x.fillRect(-92, -370, 184, 84); roof(-368, 198, 66, D); x.fillStyle = E; x.fillRect(-50, -448, 100, 50); roof(-446, 124, 54, D);
  for (const d of [-1, 1]) { x.strokeStyle = '#e8cdb4'; x.lineCap = 'round'; for (let k = 0; k < 4; k++) { x.lineWidth = 9 - k; x.beginPath(); x.moveTo(d * (172 + k * 34), 0); x.quadraticCurveTo(d * (250 + k * 34), -90 - 12 * k, d * (196 + k * 32), -176 + k * 26); x.stroke(); } }
  for (let k = 0; k < 46; k++) { const X = (H(k) - .5) * 640, r = 11 + 8 * H(k + 4), Y = -r * .6 - max(0, 30 - abs(X) * .12) * H(k + 8); x.fillStyle = k % 3 ? '#4d1016' : '#b98a75'; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); x.fillStyle = '#16040a'; x.beginPath(); x.arc(X - r * .35, Y, r * .24, 0, TAU); x.arc(X + r * .35, Y, r * .24, 0, TAU); x.fill(); } x.restore();
  for (let k = 0; k < 9; k++) { const c = t * 2.6 + H(k) * 9, n = floor(c), u = c - n, h = n * 7 + k; if (u > .4) continue; const X = fx + (H(h) - .4) * 900 * s, Y = gy - H(h + 1) * 620 * s, a = (H(h + 2) - .5) * 1.6; blade(X, Y, a, 420 * s, u / .4, 3 * s, '255,225,205'); }
}
function blade(X, Y, a, L, u, w, col) { const h = out(u * 3), f = 1 - st(.35, 1, u); x.save(); x.translate(X, Y); x.rotate(a); x.fillStyle = `rgba(${col},${f})`; x.beginPath(); x.moveTo(-L * h, 0); x.quadraticCurveTo(0, -w, L * h, 0); x.quadraticCurveTo(0, w, -L * h, 0); x.fill(); x.restore(); }

/* ---------- lettering behind the fighters ---------- */
const WORDS = [[S[2] + 2.1, S[2] + 7.3, 'INFINITY', BLUE], [S[4] + 1.2, S[4] + 6.2, 'DISMANTLE', RED], [S[5] + 2.4, S[5] + 7, 'MAHORAGA', '#cfc2ff'], [S[6] + 1.2, S[6] + 3.6, 'BLUE', BLUE], [S[6] + 4.35, S[6] + 7.4, 'RED', RED]];
function words(t) { for (const [a, b, w, c] of WORDS) { if (t < a || t > b) continue; const u = out((t - a) / .35), f = 1 - st(b - .5, b, t); x.save(); const size = min(W * 1.32 / w.length, Hh * .44); x.font = `italic 900 ${size}px "Avenir Next Condensed","Roboto Condensed","Arial Narrow",Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.translate(W / 2 + (1 - u) * W * .3 - (t - a) * 9 * base, Hh * .3); const mw = x.measureText(w).width; x.scale(min(1.35, W * .94 / mw), 1); x.globalAlpha = u * f * .82; x.fillStyle = c; x.fillText(w, 0, 0); x.restore(); } }

const CAM = [[0, 0, -760, 1], [6.4, 0, -240, 1.12], [S[1] + 1, 0, -200, 1.25], [S[1] + 6, 0, -185, 1.6], [S[2] + 1.2, 0, -190, 1.55], [S[2] + 2.1, -170, -165, 2.5], [S[2] + 7, -175, -160, 2.9], [S[2] + 7.8, -40, -190, 1.6], [S[3] + .8, 10, -165, 2.2], [S[3] + 3.6, 20, -165, 2.3], [S[3] + 5.2, 60, -300, 2.05], [S[3] + 6.4, 40, -170, 2.1], [S[3] + 7.8, 70, -160, 2.7], [S[3] + 9.5, 0, -220, 1.35], [S[4] + 3, 0, -240, 1.25], [S[4] + 8.5, 0, -270, 1.12], [S[5] + 2, 160, -300, 1.12], [S[5] + 5.6, 190, -330, 1.2], [S[5] + 7.2, -160, -240, 1.35], [S[6] + 1, -260, -210, 1.5], [S[6] + 3.8, -220, -220, 1.42], [S[6] + 7, 0, -240, 1.18], [S[7] + 2, -330, -215, 1.9], [S[7] + 4.2, -390, -215, 2.3], [S[7] + 5, 60, -260, 1.05], [S[7] + 8.5, 40, -250, 1.1], [S[8] + 1.4, 0, -190, 1.35], [S[8] + 4, 0, -230, 1.12], [S[8] + 12.4, 0, -220, 1.28], [S[8] + 13.2, 0, -230, 1.1], [S[9] + 4, 0, -230, 1.18], [S[10], 0, -330, 1]];
function camAt(t) { let i = 1; while (i < CAM.length - 1 && t > CAM[i][0]) i++; const a = CAM[i - 1], b = CAM[i], u = st(0, 1, (t - a[0]) / (b[0] - a[0])); return { x: lerp(a[1], b[1], u), y: lerp(a[2], b[2], u), z: lerp(a[3], b[3], u) }; }

// Lamps, signals and wires on the far kerb.
function street(t, X, s, by, dawn, hl) {
  const gone = v => hl && hl.o > .1 && v > hl.from - 40 && v < hl.x; x.save(); x.lineCap = 'round'; const ink = dawn > .4 ? '#3a2c48' : '#0b0d22';
  x.strokeStyle = ink; x.lineWidth = 1.1 * s; const P = [-1360, -980, -600, 520, 900, 1280]; for (let i = 0; i < P.length - 1; i++) if (!gone(P[i]) && !gone(P[i + 1]) && P[i + 1] - P[i] < 500) for (const h of [205, 196, 172]) { x.beginPath(); x.moveTo(X(P[i]), by - h * s); x.quadraticCurveTo(X((P[i] + P[i + 1]) / 2), by - (h - 26) * s, X(P[i + 1]), by - h * s); x.stroke(); }
  for (const v of P) { if (gone(v)) continue; const px = X(v); if (px < -200 * s || px > W + 200 * s) continue; x.strokeStyle = ink; x.lineWidth = 5 * s; x.beginPath(); x.moveTo(px, by + 4 * s); x.lineTo(px, by - 212 * s); x.stroke(); x.lineWidth = 3 * s; x.beginPath(); x.moveTo(px - 18 * s, by - 203 * s); x.lineTo(px + 18 * s, by - 203 * s); x.moveTo(px, by - 150 * s); x.quadraticCurveTo(px + 8 * s, by - 168 * s, px + 44 * s, by - 168 * s); x.stroke(); x.fillStyle = ink; x.fillRect(px - 9 * s, by - 190 * s, 15 * s, 22 * s);
    const lx = px + 46 * s, ly = by - 165 * s, on = 1 - dawn * .85; x.save(); x.globalCompositeOperation = 'lighter'; let g = x.createLinearGradient(0, ly, 0, by + 30 * s); g.addColorStop(0, `rgba(255,214,160,${.3 * on})`); g.addColorStop(1, 'rgba(255,190,130,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(lx - 5 * s, ly); x.lineTo(lx + 5 * s, ly); x.lineTo(lx + 74 * s, by + 30 * s); x.lineTo(lx - 74 * s, by + 30 * s); x.fill(); g = x.createRadialGradient(lx, ly, 0, lx, ly, 46 * s); g.addColorStop(0, `rgba(255,232,200,${.9 * on})`); g.addColorStop(.12, `rgba(255,205,150,${.4 * on})`); g.addColorStop(1, 'rgba(255,190,130,0)'); x.fillStyle = g; x.fillRect(lx - 46 * s, ly - 46 * s, 92 * s, 92 * s); x.restore(); }
  for (const [v, d] of [[-440, 1], [380, -1]]) { if (gone(v)) continue; const px = X(v); x.strokeStyle = ink; x.lineWidth = 4 * s; x.beginPath(); x.moveTo(px, by + 4 * s); x.lineTo(px, by - 128 * s); x.lineTo(px + d * 40 * s, by - 132 * s); x.stroke(); x.fillStyle = ink; x.fillRect(px + (d > 0 ? 26 : -66) * s, by - 141 * s, 40 * s, 15 * s); for (let k = 0; k < 3; k++) { const lit = k === (floor(t / 9) % 2 ? 2 : 0); x.fillStyle = lit ? ['#39e0a0', '#ffc53d', '#ff4a4a'][k] : 'rgba(80,80,110,.5)'; x.beginPath(); x.arc(px + (d > 0 ? 33 + k * 13 : -59 + k * 13) * s, by - 133.5 * s, 4.4 * s, 0, TAU); x.fill(); } }
  x.fillStyle = ink; for (let v = -1500; v < 1500; v += 60) if (abs(v) > 470 && !gone(v)) { x.fillRect(X(v), by - 17 * s, 3 * s, 20 * s); x.fillRect(X(v), by - 16 * s, 60 * s, 2.4 * s); x.fillRect(X(v), by - 8 * s, 60 * s, 1.6 * s); } x.restore();
}
// Rain falls on the story clock too, so Infinity can stop it in the air.
function rain(t, a, hold, s, X, gy, cam) {
  if (a < .01) return; x.save(); x.lineCap = 'round'; for (const [n, z, len, w, al] of [[190, .55, 20, .8, .2], [120, 1, 40, 1.2, .26], [34, 1.9, 90, 2, .16]]) { x.strokeStyle = `rgba(200,212,255,${al * a})`; x.lineWidth = w * base; const L = lerp(len, 5 + 3 * z, hold) * base; x.beginPath(); for (let i = 0; i < n; i++) { const v = (900 + 500 * H(i + n)) * z, yy = ((H(i * 1.7 + n) * 1.3 * Hh + t * v * base) % (1.3 * Hh)) - .15 * Hh, xx = ((H(i * 3.1 + n) * 1.2 * W - cam.x * s * z * .5 - t * v * .12 * base) % (1.2 * W) + 1.2 * W) % (1.2 * W) - .1 * W; x.moveTo(xx, yy); x.lineTo(xx + L * .12, yy - L); } x.stroke(); }
  x.lineWidth = 1.1 * base; for (let i = 0; i < 70; i++) { const c = t * 2.6 + H(i) * 5, k = floor(c), u = c - k, px = H(k * 7.3 + i) * W, d = H(k * 3.7 + i * 1.3), py = lerp(gy - 14 * s, Hh, d * d), R = (3 + 13 * d) * s * u; x.strokeStyle = `rgba(205,215,255,${(1 - u) * .34 * a * (1 - hold)})`; x.beginPath(); x.ellipse(px, py, R, R * .28, 0, 0, TAU); x.stroke(); } x.restore();
}
function draw(t, wall, idle) {
  const cam = idle ? { x: W > Hh ? -235 : 0, y: W > Hh ? -205 : -60, z: W > Hh ? 1.3 : 1.15 } : camAt(t); let hit = 0; for (const [a, k] of HITS) if (t > a) hit = max(hit, k * exp(-(t - a) * 5)); if (calm) hit = 0; if (t > S[5] + 1 && t < S[5] + 2.6) hit = max(hit, .25); cam.x += sin(t * 71) * hit * 9; cam.y += cos(t * 83) * hit * 8;
  const s = base * cam.z, gy = Hh / 2 - cam.y * s, X = v => W / 2 + (v - cam.x) * s, dawn = st(S[9], S[9] + 7, t), dom = t >= S[8] + 1.6 && t < S[8] + 12.7;
  const fx = { gy: gy / Hh, rings: [], bloom: 1, ab: hit * .5, wet: 1, flash: 0, sat: 1 }, g = actor(G, t), k = actor(K, t);
  // sky
  let q = x.createLinearGradient(0, gy - 1100 * base * cam.z, 0, gy); const mixc = (a, b) => `rgb(${a.map((v, i) => lerp(v, b[i], dawn) | 0)})`; q.addColorStop(0, mixc([8, 10, 34], [38, 58, 120])); q.addColorStop(.55, mixc([26, 28, 82], [150, 112, 160])); q.addColorStop(1, mixc([92, 60, 130], [255, 178, 128])); x.fillStyle = q; x.fillRect(0, 0, W, Hh);
  const ss = base * (1 + (cam.z - 1) * .12), sy = v => Hh / 2 + (v - cam.y * .32 + 0) * ss;
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(220,225,255,${(.2 + .5 * H(i)) * (1 - dawn)})`; const z = (1 + H(i + 5)) * base; x.fillRect(H(i + 200) * W, H(i + 300) * gy * .8, z, z); }
  { const mx = W / 2 + 150 * ss, my = sy(-430) + dawn * 260 * ss, r = 128 * ss; q = x.createRadialGradient(mx, my, r * .9, mx, my, r * 2.6); q.addColorStop(0, `rgba(190,180,255,${.4 * (1 - dawn)})`); q.addColorStop(1, 'rgba(120,110,220,0)'); x.fillStyle = q; x.fillRect(0, 0, W, Hh); x.globalAlpha = 1 - dawn * .7; x.drawImage(MOON, mx - r, my - r, r * 2, r * 2); x.globalAlpha = 1;
    for (const [o, w, yy, a, v] of [[0, 1500, -560, .85, 5], [700, 1900, -420, .7, 8], [300, 1300, -690, .6, 3]]) { const span = w * 1.6, px = ((o + t * v) % span + span) % span - span / 2; x.globalAlpha = a * (1 - dawn * .35); for (const e of [-1, 0, 1]) x.drawImage(CLOUD, W / 2 + (px + e * span - w / 2) * ss, sy(yy), w * ss, w * .3 * ss); } x.globalAlpha = 1; }
  // city, on its own layer so Hollow Purple can take a bite out of it
  const by = gy - 22 * s, hl = hole(t), rise = st(S[5] + 1, S[5] + 2.6, t), sw = out((t - (S[5] + 6.6)) / .45) * (1 - st(S[5] + 8, S[5] + 9.4, t));
  m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, W, Hh); drawTowers(m, farT, t, cam, .42, by, false); q = m.createLinearGradient(0, by - 480 * s, 0, by); q.addColorStop(0, 'rgba(96,70,150,0)'); q.addColorStop(1, dawn ? `rgba(${lerp(120, 255, dawn)},${lerp(80, 170, dawn)},${lerp(160, 140, dawn)},.62)` : 'rgba(120,80,160,.5)'); m.globalCompositeOperation = 'source-atop'; m.fillStyle = q; m.fillRect(0, 0, W, Hh); m.globalCompositeOperation = 'source-over'; drawTowers(m, towers, t, cam, .8, by, true);
  if (dawn > 0) { m.globalCompositeOperation = 'source-atop'; m.fillStyle = `rgba(255,150,120,${.2 * dawn})`; m.fillRect(0, 0, W, Hh); m.globalCompositeOperation = 'source-over'; }
  const trench = c => { c.beginPath(); c.arc(X(hl.from), gy + hl.y * s, hl.r * s, PI / 2, PI * 1.5); c.arc(max(X(hl.from), X(hl.x)), gy + hl.y * s, hl.r * s, -PI / 2, PI / 2); c.closePath(); };
  if (hl) { m.globalCompositeOperation = 'destination-out'; m.fillStyle = '#000'; trench(m); m.fill(); m.globalCompositeOperation = 'source-atop'; trench(m); m.strokeStyle = `rgba(190,110,255,${.25 + .75 * exp(-hl.o * .35)})`; m.lineWidth = 12 * s; m.stroke(); m.globalCompositeOperation = 'source-over'; }
  x.drawImage(mid, 0, 0); q = x.createLinearGradient(0, by - 330 * s, 0, by); q.addColorStop(0, 'rgba(30,22,70,0)'); q.addColorStop(1, `rgba(${lerp(34, 190, dawn)},${lerp(24, 120, dawn)},${lerp(74, 130, dawn)},.62)`); x.fillStyle = q; x.fillRect(0, by - 330 * s, W, 330 * s); words(t);
  // ground
  q = x.createLinearGradient(0, by, 0, Hh); q.addColorStop(0, mixc([44, 38, 84], [150, 104, 122])); q.addColorStop(1, mixc([12, 13, 34], [44, 36, 62])); x.fillStyle = q; x.fillRect(0, by, W, Hh - by);
  x.save(); x.beginPath(); x.rect(0, by, W, Hh - by); x.clip(); x.globalAlpha = .5; { const tw = 420 * s, x0 = X(-2600); for (let i = 0; i < 14; i++) for (const [y0, h] of [[by, 46], [by + 46 * s, 130], [by + 176 * s, 420]]) x.drawImage(ROAD, 0, 0, 256, 256, x0 + i * tw, y0, tw + 1, h * s); } x.restore();
  street(t, X, s, by, dawn, hl);
  const pt = (vx, kk) => [W / 2 + (vx - cam.x) * s * kk, gy + 44 * s * (kk - 1) + 0]; x.fillStyle = `rgba(214,214,240,${.5 + .15 * dawn})`; const quad = (a, b, c, d) => { x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.lineTo(...c); x.lineTo(...d); x.fill(); };
  for (let i = -26; i < 26; i++) { quad(pt(i * 58, 1.5), pt(i * 58 + 30, 1.5), pt(i * 58 + 30, 2.15), pt(i * 58, 2.15)); quad(pt(i * 58 + 10, .62), pt(i * 58 + 40, .62), pt(i * 58 + 40, .8), pt(i * 58 + 10, .8)); } for (let i = 0; i < 13; i++) { const a = 2.4 + i * .34, X0 = -250 + i * 42; quad(pt(X0, a), pt(X0 + 150, a), pt(X0 + 158, a + .17), pt(X0 + 8, a + .17)); }
  // dust: held still while Infinity holds the fist, dragged in by Blue
  const hold = st(S[2] + 2, S[2] + 2.4, t) * (1 - st(S[2] + 7.2, S[2] + 7.4, t)), pull = st(S[6] + 1.2, S[6] + 3.6, t) * (t < S[6] + 4.2 ? 1 : 0), push = t > S[6] + 4.35 ? out((t - S[6] - 4.35) / .8) * (1 - st(S[6] + 6, S[7], t)) : 0, bo = [-410, -240];
  for (let i = 0; i < 170; i++) { const tt = lerp(t, S[2] + 2.2, hold), z = .5 + H(i + 3) * 1.4; let px = ((H(i) * 2400 + tt * (20 + 40 * H(i + 1)) * (dawn ? .4 : 1)) % 2400) - 1200, py = -((H(i + 7) * 900 + tt * 16 * H(i + 2)) % 900); if (pull) { const a = atan2(py - bo[1], px - bo[0]) + pull * 3.2, r = hypot(px - bo[0], py - bo[1]) * (1 - pull * .86); px = bo[0] + cos(a) * r; py = bo[1] + sin(a) * r; } if (push) { const a = atan2(py - bo[1], px - bo[0]); px += cos(a) * push * 520; py += sin(a) * push * 360; } x.fillStyle = i % 5 ? `rgba(215,205,255,${.28 + .3 * H(i)})` : `rgba(255,190,130,${.7 - .3 * dawn})`; x.fillRect(X(px), gy + py * s, z * 1.7 * s, z * 1.7 * s); }
  if (pull || push) for (let i = 0; i < 34; i++) { const a0 = H(i) * TAU, r0 = 330 + 480 * H(i + 1), u = clamp(pull * 1.2 - H(i + 2) * .25), a = a0 + u * 2.6, r = push ? 90 + push * r0 * 1.3 : lerp(r0, 60 + 50 * H(i + 4), u), px = bo[0] + cos(a) * r, py = min(-6, bo[1] + sin(a) * r * .72), z = 8 + 20 * H(i + 6); x.save(); x.translate(X(px), gy + py * s); x.rotate(a * 3 + t); x.fillStyle = '#1c1c40'; x.strokeStyle = push ? '#ff6d5c' : '#6fcbff'; x.lineWidth = 1.5 * s; x.beginPath(); for (let j = 0; j < 5; j++) { const b = j / 5 * TAU, rr = z * s * (.7 + .5 * H(i * 5 + j)); x.lineTo(cos(b) * rr, sin(b) * rr); } x.closePath(); x.fill(); x.stroke(); x.restore(); }

  const wetA = (1 - dawn) * (dom || t > S[8] + 1.2 ? 0 : 1) * (1 - st(S[7] + 2.4, S[7] + 3.4, t) * (t < S[7] + 5.4 ? 1 : 1 - st(S[7] + 5.4, S[7] + 7, t))), rt = t < S[2] + 2 ? t : t < S[2] + 7.3 ? S[2] + 2 + (1 - exp(-(t - S[2] - 2) * 5)) * .05 : t - 5.25; rain(rt, wetA, hold, s, X, gy, cam);
  const scene = (fn) => { x.save(); x.translate(W / 2 - cam.x * s, gy); x.scale(s, s); fn(); x.restore(); };
  // domains replace the world
  if (dom) {
    const o = t - S[8] - 1.6, r = 60 + 1700 * st(0, 2.6, o), seam = W / 2 + sin(t * 1.4) * 26 * s * st(2.6, 5, o), jag = i => (H(i + floor(t * 12) * 3) - .5) * 24 * s; fx.wet = .75;
    const L = [], n = 22; for (let i = 0; i <= n; i++) L.push([seam + (i % 2 ? 1 : -1) * 7 * s + jag(i), Hh * i / n]);
    for (const side of [0, 1]) { const f = side ? X(k.x) : X(g.x); x.save(); x.beginPath(); x.moveTo(side ? W + 9 : -9, 0); L.forEach(p => x.lineTo(...p)); x.lineTo(side ? W + 9 : -9, Hh); x.clip(); x.beginPath(); x.arc(f, gy - 150 * s, r * s, 0, TAU); x.clip(); side ? shrineDomain(t, f, gy, s) : voidDomain(t, f, gy, s); if (side) { q = x.createLinearGradient(0, gy, 0, Hh); q.addColorStop(0, '#8e1019'); q.addColorStop(1, '#2a0409'); } else { q = x.createLinearGradient(0, gy, 0, Hh); q.addColorStop(0, '#14308f'); q.addColorStop(1, '#050818'); } x.fillStyle = q; x.fillRect(0, gy, W, Hh); x.restore(); if (r < 1700) { x.save(); x.beginPath(); x.rect(side ? seam : 0, 0, side ? W : seam, Hh); x.clip(); x.strokeStyle = side ? '#ff8a6b' : '#c8efff'; x.lineWidth = 7 * s; x.beginPath(); x.arc(f, gy - 150 * s, r * s, 0, TAU); x.stroke(); x.restore(); } }
    const met = st(1.0, 1.7, o); if (met) { x.save(); x.globalCompositeOperation = 'lighter'; for (const [w, a] of [[46, .16], [18, .4], [5, 1]]) { x.strokeStyle = `rgba(255,246,235,${a * met})`; x.lineWidth = w * s * (.8 + .3 * sin(t * 23)); x.beginPath(); L.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke(); } for (let i = 0; i < 40; i++) { const u = (H(i) + t * (.8 + H(i + 2))) % 1, d = H(i + 3) > .5 ? 1 : -1; x.fillStyle = `rgba(255,240,220,${1 - u})`; const z = 5 * s * (1 - u); x.fillRect(seam + d * u * 190 * s, H(i + 9) * Hh + u * u * 90 * s, z, z); } x.restore(); }
    fx.ab += .12 * st(6, 11, o); fx.flash = st(10.5, 11.1, o) * .9;
  }
  // Hollow Purple: the world goes white before it goes off
  const inv = st(S[7] + 2.7, S[7] + 3.5, t) * (t < S[7] + 4.4 ? 1 : 0); if (inv) { x.fillStyle = `rgba(238,232,255,${inv})`; x.fillRect(0, 0, W, Hh); fx.wet = 1 - inv * .6; fx.bloom = 1 - inv * .93; }

  scene(() => {
    if (rise > 0 && t < S[7] + 6) { const pool = rise * (1 - st(S[7] + 5, S[7] + 6, t)); x.fillStyle = '#0a0618'; x.strokeStyle = '#8f7bff'; x.lineWidth = 2; x.beginPath(); x.ellipse(250, 5, 250 * pool, 22 * pool, 0, 0, TAU); x.fill(); x.stroke(); if (hl) { x.save(); x.beginPath(); x.rect(-3000, -3000, 6000, 6000); x.arc(hl.x, hl.y, hl.r * 1.6, 0, TAU, true); x.rect(-3000, -3000, 3000 + hl.x, 6000); x.clip('evenodd'); x.globalAlpha = 1 - st(.4, 1.1, hl.o); } if (!hl || hl.o < 1.1) giant(x, 230 - sw * 330 - st(S[5] + 6, S[5] + 7, t) * 70, 0, t, rise, sw); if (hl) x.restore(); }
    // slashes
    SLASH.forEach(([a, sx, y, r], i) => { const u = (t - a) / .55; if (u > 0 && u < 1) blade(sx - 420, y, r, 820, u, 5.5, '255,235,228'); });
    // afterimages on fast moves
    for (const [who, keys, a, f] of [['k', K, k, -1], ['g', G, g, 1]]) { for (const d of [.1, .05]) { const b = actor(keys, t - d); if (hypot(b.x - a.x, b.y - a.y) > 16) { x.globalAlpha = d > .07 ? .22 : .4; person(x, who, b, t, f, .8); x.globalAlpha = 1; } } }
    const still = 1 - hold * .85; if (!inv) for (const [a, c] of [[g, '88,200,255'], [k, '255,59,63']]) { const r = x.createRadialGradient(a.x, a.y - 100, 10, a.x, a.y - 100, 190); r.addColorStop(0, `rgba(${c},${.4 - .25 * dawn})`); r.addColorStop(1, `rgba(${c},0)`); x.fillStyle = r; x.fillRect(a.x - 200, a.y - 300, 400, 400); }
    const flip = g.x > k.x ? -1 : 1; person(x, 'k', k, t, -flip, inv ? .25 : 1 - dawn * .3, still * (dom ? 2 : 1)); person(x, 'g', g, t, flip, inv ? .25 : 1 - dawn * .3, still * (dom ? 2 : 1));
    // Infinity
    const inf = hold + (t > S[4] + 1.2 && t < S[4] + 6.4 ? .8 * (st(S[4] + 1.2, S[4] + 1.4, t) - st(S[4] + 5.4, S[4] + 6.4, t)) : 0); if (inf > .01) { const fxx = hold ? k.x - 116 : g.x + 74, fy = -154; x.save(); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const u = (i / 9 + t * .13) % 1; x.strokeStyle = `rgba(140,220,255,${inf * (1 - u) * .85})`; x.lineWidth = 2.4 * (1 - u) + .4; x.beginPath(); x.ellipse(fxx - u * 12, fy, 8 + u * 34, 14 + u * 104, 0, 0, TAU); x.stroke(); } x.restore(); }
    // clashes
    for (const [a, kk, hx, hy] of HITS) { const o = t - a; if (o < 0 || o > .5 || t > S[4]) continue; x.save(); x.globalCompositeOperation = 'lighter'; x.translate(hx, hy); x.fillStyle = `rgba(255,248,235,${1 - o * 2})`; x.beginPath(); for (let j = 0; j < 18; j++) { const r = (j % 2 ? 12 : 60 + 70 * H(j + a)) * kk * (.4 + out(o * 3)); x.lineTo(cos(j / 18 * TAU + a) * r, sin(j / 18 * TAU + a) * r); } x.fill(); x.restore(); }
    // orbs
    const oB = st(S[6] + .9, S[6] + 1.6, t), join = st(S[7] + .8, S[7] + 2.9, t), oR = st(S[6] + 3.7, S[6] + 4.3, t); const cx0 = -400, cy0 = -232;
    if (oB && t < S[7] + 3) orb(x, lerp(bo[0], cx0, join) + (t > S[6] + 4.6 ? -38 * (1 - join) : 0), lerp(bo[1], cy0, join) - (t > S[6] + 4.6 ? 62 * (1 - join) : 0), oB * lerp(30, 17, st(S[6] + 4, S[6] + 5, t)), '#9fe6ff', '#1c7dff', t);
    if (oR && t < S[7] + 3) orb(x, lerp(-370, cx0, join), lerp(-190, cy0, join), oR * lerp(26, 17, st(S[6] + 5, S[6] + 6, t)), '#ffb1a0', '#ff2430', -t);
    if (t > S[7] + 2.6 && t < S[7] + 6.2) { const u = hl ? hl.x : cx0, r = hl ? hl.r * .62 : 10 + 24 * st(S[7] + 2.6, S[7] + 4.2, t); if (hl) { x.save(); x.globalCompositeOperation = 'lighter'; const e = exp(-hl.o * 1.4), lg = x.createLinearGradient(cx0, 0, u, 0); lg.addColorStop(0, `rgba(150,70,255,${.1 * e})`); lg.addColorStop(1, `rgba(200,120,255,${.85 * e})`); x.fillStyle = lg; x.beginPath(); x.moveTo(cx0, hl.y); x.lineTo(u, hl.y - hl.r); x.lineTo(u, hl.y + hl.r); x.fill(); x.restore(); } if (inv) { x.fillStyle = `rgba(70,16,150,${inv})`; x.beginPath(); x.arc(u, cy0, r * 1.9, 0, TAU); x.fill(); } orb(x, u, hl ? hl.y : cy0, r, '#e6c4ff', '#8a2bff', t * 2); }
  });
  // domain break: shards
  const br = t - (S[8] + 12.6); if (br > 0 && br < 1.6) { x.save(); for (let i = 0; i < 70; i++) { const a = H(i) * TAU, r = (80 + 1300 * br * (.4 + H(i + 1))) * s, z = (14 + 70 * H(i + 2)) * s; x.save(); x.translate(W / 2 + cos(a) * r, gy - 200 * s + sin(a) * r * .8 + br * br * 300 * s); x.rotate(br * 5 * (H(i + 3) - .5) + a); x.globalAlpha = 1 - br / 1.6; x.fillStyle = i % 2 ? '#7fb8ff' : '#ff6a5c'; x.beginPath(); x.moveTo(-z, 0); x.lineTo(z * .4, -z * .5); x.lineTo(z * .7, z * .4); x.fill(); x.restore(); } x.restore(); }
  for (const [a, kk, hx, hy] of HITS) { const o = t - a; if (o > 0 && o < 1) fx.rings.push([X(hx) / W, (gy + hy * s) / Hh, o * 1.5 * cam.z * .55, kk * .022 * (1 - o)]); if (o >= 0 && o < .4 && kk > 1.7) fx.flash = max(fx.flash, (1 - o / .4) * .85); }
  if (pull) fx.pinch = [X(bo[0]) / W, (gy + bo[1] * s) / Hh, .34, pull * .42]; if (calm) fx.flash *= .25; if (br > 0 && br < .8 && !calm) fx.flash = max(fx.flash, 1 - br / .8);
  fx.sat = 1 - hold * .35; fx.rings = fx.rings.slice(-3); return fx;
}

/* ---------- lens: bloom, wet-street reflection, shock distortion ---------- */
function lens(gl) {
  const V = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}', P = (f) => { const g = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, 'precision highp float;varying vec2 v;uniform sampler2D a,b;' + f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(g, h); } gl.bindAttribLocation(g, 0, 'p'); gl.linkProgram(g); const u = {}; return { g, u: n => u[n] ??= gl.getUniformLocation(g, n) }; };
  const blur = P('uniform vec2 d;uniform float k;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-6;i<=6;i++){float f=float(i),q=exp(-f*f/14.);vec3 s=texture2D(a,v+d*f).rgb;if(k>.5)s*=smoothstep(.5,1.,max(s.r,max(s.g,s.b)));c+=s*q;w+=q;}gl_FragColor=vec4(c/w,1.);}');
  const fin = P(`uniform vec3 r0,r1,r2;uniform vec3 s;uniform vec4 pn;uniform float gy,ab,wet,fl,sat,t,asp,bl;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  vec2 ring(vec2 u,vec3 r,float k){vec2 d=(u-r.xy)*vec2(asp,1.);float l=length(d)+1e-4;return d/l*exp(-pow((l-r.z)*13.,2.))*k;}
  vec3 S(vec2 u){vec3 c=texture2D(a,u).rgb+texture2D(b,u).rgb*.95*bl;return c;}
  void main(){vec2 u=vec2(v.x,1.-v.y);u+=ring(u,r0,s.x)+ring(u,r1,s.y)+ring(u,r2,s.z);
   if(pn.w>0.){vec2 d=(u-pn.xy)*vec2(asp,1.);float l=length(d),q=pn.w*exp(-l*l/(pn.z*pn.z)*3.),A=q*1.6;d=mat2(cos(A),-sin(A),sin(A),cos(A))*d*(1.+q*1.1);u=pn.xy+d/vec2(asp,1.);}
   float e=ab*.012;vec2 o=(u-.5)*e;vec3 c=vec3(S(u+o).r,S(u).g,S(u-o).b);
   if(u.y>gy){float d=u.y-gy,w=n(vec2(u.x*90.*asp/(1.+d*6.),d*210./(1.+d*5.)+t*.7))-.5;vec2 m=vec2(u.x+w*.014*(1.+d*4.),gy-d*1.25+w*.03);float pud=.34+.5*smoothstep(.42,.62,n(vec2(u.x*asp*5./(.4+d*2.),d*26./(.3+d*1.6))));c+=S(clamp(m,0.,1.))*pud*wet*exp(-d*1.5)*smoothstep(0.,.012,d);}
   float g=dot(c,vec3(.3,.6,.1));c=mix(vec3(g)*vec3(.92,.97,1.12),c,sat);c=mix(c,vec3(1.),fl);vec2 z=v-.5;c*=1.-dot(z,z)*.55*(1.-fl);c+=(h(v*917.+t)-.5)*.035;gl_FragColor=vec4(c,1.);}`);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const src = tex(), A = [tex(), tex()], F = A.map(() => gl.createFramebuffer()); let bw = 0, bh = 0;
  const size = () => { bw = max(2, W >> 2); bh = max(2, Hh >> 2); A.forEach((t, i) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, bw, bh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, F[i]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); }); };
  const pass = (from, to, dx, dy, k) => { gl.bindFramebuffer(gl.FRAMEBUFFER, F[to]); gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform2f(blur.u('d'), dx / bw, dy / bh); gl.uniform1f(blur.u('k'), k); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  return { size, draw(f, t) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.viewport(0, 0, bw, bh); gl.useProgram(blur.g); pass(src, 0, 1, 0, 1); pass(A[0], 1, 0, 1, 0); pass(A[1], 0, 2.6, 0, 0); pass(A[0], 1, 0, 2.6, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh); gl.useProgram(fin.g); gl.bindTexture(gl.TEXTURE_2D, src); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, A[1]); gl.uniform1i(fin.u('b'), 1); gl.uniform1i(fin.u('a'), 0); const R = i => f.rings[i] || [0, 0, 9, 0]; for (let i = 0; i < 3; i++) gl.uniform3f(fin.u('r' + i), ...R(i).slice(0, 3)); gl.uniform3f(fin.u('s'), R(0)[3], R(1)[3], R(2)[3]); gl.uniform4f(fin.u('pn'), ...(f.pinch || [0, 0, 1, 0])); for (const [k, v] of [['gy', f.gy], ['ab', f.ab], ['wet', f.wet], ['fl', f.flash], ['sat', f.sat], ['bl', f.bloom], ['t', t % 100], ['asp', W / Hh]]) gl.uniform1f(fin.u(k), v); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
  } };
}

/* ---------- sound, synthesised ---------- */
let ac, bus, noise, drone, wetG;
const voice = narration('narration.mp3', [[1.6,4.0],[8.6,11.6],[16.3,18.6],[22.5,24.5],[33.1,35.2],[42.6,47.2],[53.0,56.0],[59.8,63.3],[68.9,72.5],[83.2,85.9]]);
function audio() { ac = new (window.AudioContext || window.webkitAudioContext)(); const c = ac.createDynamicsCompressor(); bus = ac.createGain(); bus.gain.value = .55; bus.connect(c).connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; drone = ac.createGain(); drone.gain.value = 0; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; for (const h of [55, 55.4, 82.4, 110.7]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; const g = ac.createGain(); g.gain.value = .07; o.connect(g).connect(f); o.start(); } f.connect(drone).connect(bus); const rs = ac.createBufferSource(), rf = ac.createBiquadFilter(); rs.buffer = noise; rs.loop = true; rf.type = 'highpass'; rf.frequency.value = 1700; wetG = ac.createGain(); wetG.gain.value = 0; rs.connect(rf).connect(wetG).connect(bus); rs.start(); }
const env = (v, a, d) => { const g = ac.createGain(), n = ac.currentTime; g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(v, n + a); g.gain.exponentialRampToValueAtTime(.0001, n + a + d); g.connect(bus); return g; };
const hiss = (v, a, d, type, f0, f1, q = 1) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), n = ac.currentTime; s.buffer = noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + a + d); s.connect(f).connect(env(v, a, d)); s.start(n, Math.random()); s.stop(n + a + d + .05); };
const tone = (v, a, d, type, f0, f1) => { const o = ac.createOscillator(), n = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + a + d); o.connect(env(v, a, d)); o.start(); o.stop(n + a + d + .05); };
const FX = { hit: k => { tone(.8 * min(1.2, k), .004, .32, 'sine', 170, 38); hiss(.4 * k, .002, .16, 'lowpass', 3800, 300); }, boom: () => { tone(1, .01, 1.9, 'sine', 90, 24); hiss(.6, .01, 1.5, 'lowpass', 1500, 70); }, cut: () => { hiss(.3, .01, .22, 'bandpass', 7800, 2100, 5); tone(.07, .003, .35, 'triangle', 2700, 2300); }, tick: () => { tone(.35, .002, .5, 'triangle', 620, 610); tone(.2, .002, .7, 'sine', 1240, 1225); }, rise: () => { tone(.22, 1.7, .25, 'sawtooth', 60, 520); hiss(.2, 1.7, .2, 'bandpass', 200, 4200, 2); }, rumble: () => hiss(.6, .7, 1.2, 'lowpass', 130, 80), bell: () => { for (const f of [220, 331, 442, 667]) tone(.13, .02, 3.6, 'sine', f, f * .997); }, freeze: () => { tone(.16, .02, 2.6, 'sine', 1760, 1700); tone(.1, .05, 3.4, 'sine', 2217, 2210); } };
const CUES = [...HITS.map(([a, k]) => [a, k > 1.7 ? 'boom' : 'hit', k]), ...SLASH.map(([a]) => [a, 'cut']), [S[2] + 2, 'freeze'], ...[2.6, 3.6, 4.6, 5.6].map(o => [S[5] + o, 'tick']), [S[5] + 1, 'rumble'], [S[6] + 1.1, 'rise'], [S[7] + .9, 'rise'], [S[7] + 2.7, 'freeze'], [S[8] + 1.4, 'bell'], [S[8] + 10.8, 'rise'], [S[9] + 2, 'bell']].sort((a, b) => a[0] - b[0]);

function start() {
  const gl = view.getContext('webgl', { alpha: false, antialias: false }); if (!gl) throw Error('no webgl'); const L = lens(gl);
  const size = () => { const r = min(devicePixelRatio || 1, 1.5), w = view.clientWidth || 2, h = view.clientHeight || 2, k = min(1, 1920 / (w * r)); W = max(2, w * r * k | 0); Hh = max(2, h * r * k | 0); for (const c of [view, cv, mid]) { c.width = W; c.height = Hh; } base = min(Hh / 900, W / 960); L.size(); }; new ResizeObserver(size).observe(view); size();
  let last = 0; const p = createPlayer({
    root, chapters, toggles: [{ id: 'snd', label: 'Sound', on: true }], onSeek: t => { last = t; }, unlock() { if (!ac) audio(); if (ac.state === 'suspended') ac.resume(); voice.unlock(); },
    onFrame(t, dt, wall, s) {
      const idle = !root.classList.contains('started'), tt = idle ? S[1] + 5.4 : t; L.draw(draw(tt, wall, idle), wall);
      const on = s.on('snd') && s.playing; voice.frame(t, s, s.on('snd')); if (ac) { const n = ac.currentTime, talk = voice.speaking(t); bus.gain.setTargetAtTime(talk ? .34 : .55, n, .1); wetG.gain.setTargetAtTime(on && !(t > S[2] + 2 && t < S[2] + 7.3) && t < S[8] + 1.2 && !(t > S[7] + 2.6 && t < S[7] + 5.6) ? .05 : 0, n, .08); drone.gain.setTargetAtTime(on ? (t > S[2] + 2 && t < S[2] + 7.2 ? .15 : t > S[8] && t < S[9] ? 1 : .55) : 0, ac.currentTime, .15); }
      if (on && t > last && t - last < .5) for (const [a, f, k] of CUES) if (a > last && a <= t) FX[f](k); last = t;
    }
  }); window.__p = p;
}
try { start(); } catch (e) { console.error(e); root.classList.add('failed'); }
