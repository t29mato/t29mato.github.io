// Sculpts the fighters for /animations/gojo-vs-sukuna/ as distance fields and
// bakes them to skinned meshes. Original stylised figures, no traced artwork.
//   node _scripts/gojo/bake.mjs [animations/gojo-vs-sukuna/fighters.bin]
import { writeFileSync } from 'fs';
import { gzipSync } from 'zlib';
const { min, max, abs, sqrt, sin, cos, exp, hypot, floor, PI, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const sm = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -sm(-a, -b, k);
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => hypot(...a), nrm: a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix: (a, b, t) => a.map((v, i) => lerp(v, b[i], t)) };
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const h3 = (i, j, k) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const noise = (x, y, z) => { const i = floor(x), j = floor(y), k = floor(z); let a = x - i, b = y - j, c = z - k; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const L = (dj, dk) => lerp(h3(i, j + dj, k + dk), h3(i + 1, j + dj, k + dk), a); return lerp(lerp(L(0, 0), L(1, 0), b), lerp(L(0, 1), L(1, 1), b), c); };
const seg = (p, a, b) => { const d = V.sub(b, a), q = V.sub(p, a), h = clamp(V.dot(q, d) / V.dot(d, d)); return [hypot(q[0] - d[0] * h, q[1] - d[1] * h, q[2] - d[2] * h), h]; };
const cone = (p, a, b, r1, r2) => { const [d, h] = seg(p, a, b); return d - lerp(r1, r2, h); };
const ell = (p, c, r) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], k0 = hypot(x / r[0], y / r[1], z / r[2]), k1 = hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k1 ? k0 * (k0 - 1) / k1 : -min(...r); };
const box = (q, b, r) => { const x = abs(q[0]) - b[0] + r, y = abs(q[1]) - b[1] + r, z = abs(q[2]) - b[2] + r; return hypot(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };

/* ---------- rest skeleton: facing +z, side 0 = +x ---------- */
const side = f => [1, -1].map(f);
export const J = { hips: [0, 1, 0], spine: [0, 1.12, 0], chest: [0, 1.3, 0], neck: [0, 1.52, -.012], head: [0, 1.62, 0], top: [0, 1.86, 0],
  sh: side(s => [.18 * s, 1.47, -.005]), el: side(s => [.39 * s, 1.258, -.03]), wr: side(s => [.575 * s, 1.062, .03]), hj: side(s => [.095 * s, .97, 0]), kn: side(s => [.12 * s, .53, .015]), an: side(s => [.14 * s, .09, -.02]), toe: side(s => [.155 * s, .035, .13]) };
// bone order is shared with fighters.js
const B = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, ua: [5, 6], fa: [7, 8], th: [9, 10], sh: [11, 12], ft: [13, 14], slv: [15, 16], hem: 17 };

/* ---------- cloth ---------- */
const crease = (p, j, ax, amp, w = .1, f = 88) => { const q = V.sub(p, j), t = V.dot(q, ax); if (abs(t) > w * 2.4) return 0; const n = noise(p[0] * 13 + 4, p[1] * 13, p[2] * 13); return amp * exp(-((t / w) ** 2)) * (1 - abs(sin(t * f * .5 + n * 5 + q[0] * 14 + q[2] * 22)) * 1.6); };
const drape = (p, amp, f = [9, 5, 9]) => amp * (abs(noise(p[0] * f[0] + 9, p[1] * f[1] + 3, p[2] * f[2]) - .5) * 2 - .35);

function hand(shape, s) {
  // local: +x along the fingers, +y across toward the index finger, +z out of the back of the hand
  const curl = { relax: [[.35, .45, .3], [.45, .55, .35], [.55, .6, .4], [.6, .65, .4]], fist: [[1.45, 1.7, 1.1], [1.5, 1.7, 1.1], [1.52, 1.7, 1.1], [1.55, 1.7, 1.1]], open: [[-.06, .08, .05], [-.05, .06, .05], [-.05, .08, .05], [-.04, .12, .08]], sign: [[.02, .04, .02], [.08, .1, .04], [1.45, 1.7, 1.1], [1.5, 1.7, 1.1]] }[shape];
  const S = [], sp = shape === 'open' ? .13 : shape === 'fist' ? 0 : .05; for (let i = 0; i < 4; i++) { let y = .029 - i * .0195, p = [.088 - i * i * .0022, y, .004], a = 0; const L = [[.044, .027, .021], [.049, .031, .022], [.045, .029, .022], [.036, .022, .019]][i], yaw = (1.5 - i) * sp; for (let k = 0; k < 3; k++) { a -= curl[i][k]; const q = [p[0] + cos(a) * L[k] * cos(yaw), p[1] + sin(yaw) * L[k], p[2] + sin(a) * L[k]]; S.push([p, q, .0104 - k * .0011 - (i === 3 ? .0014 : 0), .0095 - k * .0012 - (i === 3 ? .0012 : 0), k ? 0 : 1]); p = q; } }
  const T = { relax: [[.028, .034, -.006], [.06, .056, -.02], [.09, .055, -.034], [.112, .05, -.044]], fist: [[.028, .034, -.008], [.062, .05, -.034], [.088, .03, -.05], [.09, .006, -.052]], open: [[.028, .034, -.004], [.055, .064, -.008], [.078, .088, -.01], [.096, .104, -.01]], sign: [[.028, .034, -.008], [.06, .044, -.034], [.082, .02, -.046], [.088, -.002, -.047]] }[shape];
  const f = p => { const q = [p[0], p[1] * s, p[2]]; let d = box([q[0] - .048, q[1], q[2] - .001], [.05, .042 - .004 * q[0] * 8 + .003, .0155], .014); d = sm(d, cone(q, [-.05, 0, 0], [.02, 0, 0], .0265, .027), .03); d = sm(d, cone(q, T[0], T[1], .0165, .0125), .018); d = sm(d, cone(q, T[1], T[2], .0118, .0105), .006); d = sm(d, cone(q, T[2], T[3], .0104, .0085), .004); let fd = 9; for (const [a, b, r1, r2, root] of S) { const c = cone(q, a, b, r1, r2); fd = root ? min(fd, c) : sm(fd, c, .003); } d = sm(d, fd, .009); for (let i = 0; i < 4; i++) d = sm(d, ell(q, [.086 - i * i * .0022, .029 - i * .0195, .01], [.011, .009, .009]), .008); return d; };
  return { f, lo: [-.06, -.075, -.09], hi: [.23, .12, .04].map((v, i) => i === 1 ? .12 : v), cell: .0041, mat: () => 0, sym: true };
}

/* ---------- heads ---------- */
function face(o) {
  return p => { const x = abs(p[0]), q = [x, p[1], p[2]]; let d = ell(q, [0, 1.748, -.012], [.0755, .098, .094]);
    d = sm(d, ell(q, [0, 1.69, .022], [.0565, .075, .064]), .04); d = sm(d, ell(q, [.0245, 1.655, .032], [.0275, .038, .045]), .03); d = sm(d, ell(q, [0, 1.6215, .064], [.0145 * o.jaw, .0125, .0145]), .032); d = sm(d, ell(q, [.044, 1.692, .05], [.016, .016, .022]), .03);
    d = sm(d, ell(q, [.026, 1.737, .078], [.026, .008, .012]), .02); d = smax(d, -ell(q, [.031, 1.713, .099], [.021, .0125, .0145]), .016); d = sm(d, ell(q, [.0305, 1.712, .073], [.0165, .0125, .0145]), .004);
    d = sm(d, cone(q, [0, 1.728, .083], [0, 1.69, .1035], .0052, .0072), .012); d = sm(d, ell(q, [.0072, 1.686, .094], [.0062, .0052, .0082]), .006);
    d = sm(d, ell(q, [0, 1.6605, .0815], [.0175, .0042, .008]), .006); d = sm(d, ell(q, [0, 1.6505, .079], [.0145, .0048, .008]), .006); d += .0032 * exp(-(((q[1] - 1.6556) / .0016) ** 2) - (x / .021) ** 4) * (q[2] > .05);
    const e = [x - .0765, q[1] - 1.7, q[2] + .012], er = ell([e[0] * .95 + e[2] * .3, e[1], e[2]], [0, 0, 0], [.0095, .031, .0185]); d = sm(d, smax(er, -ell(e, [.009, .004, .004], [.006, .02, .011]), .004), .008);
    d = sm(d, cone(q, [0, 1.48, -.02], [0, 1.655, -.008], .058 * o.neck, .0515 * o.neck), .022); d = sm(d, cone(q, [.052, 1.665, -.03], [.02, 1.53, .032], .0095, .01), .02); if (o.trap) d = sm(d, cone(q, [.012, 1.60, -.034], [.125, 1.492, -.03], .034, .036), .03); return d; };
}
function spikes(list) { // each: root, tip, bend, r0
  const L = list.map(([a, b, m, r]) => { const c = V.add(V.mix(a, b, .5), m), pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(V.add(V.add(a.map(v => v * (1 - t) ** 2), c, 2 * t * (1 - t)), b, t * t)); } return { pts, r, lo: [0, 1, 2].map(i => min(...pts.map(q => q[i])) - r), hi: [0, 1, 2].map(i => max(...pts.map(q => q[i])) + r) }; });
  return p => { let d = 9; for (const q of L) { let o = 0; for (let i = 0; i < 3; i++) { const e = max(q.lo[i] - p[i], p[i] - q.hi[i], 0); o += e * e; } if (o > .0009 && sqrt(o) > d) continue; let c = 9; for (let i = 0; i < 6; i++) { const R = t => q.r * (1 - t) ** .92 * (.82 + .55 * sin(min(1, t * 2.2) * PI * .5)) * .8 + .0004; c = min(c, cone(p, q.pts[i], q.pts[i + 1], R(i / 6), R((i + 1) / 6))); } d = sm(d, c, .0045); } return d; };
}
const scalp = (az, el, k = 1) => [sin(az) * cos(el) * .079 * k, 1.752 + sin(el) * .1 * k, cos(az) * cos(el) * .096 * k - .012]; // az 0 = front
// Few, large, sharply tapering locks: a drawn head of hair, not a brush.
function hairGojo() { seed = 23; const L = []; const N = 92;
  for (let i = 0; i < N; i++) { const el = Math.asin(lerp(-.34, .995, (i + .5) / N)), az = i * 2.39996 + (rnd() - .5) * .3, front = cos(az) * cos(el), top = ss(.3, 1.1, el); if (front > .45 && el < .55) continue; if (abs(sin(az)) > .8 && front > -.1 && el < -.02) continue;
    const a = scalp(az, el, .92), out = [sin(az), 0, cos(az)], n = V.nrm([sin(az) * cos(el), sin(el), cos(az) * cos(el)]), l = lerp(.088, .112, top) * (.8 + .4 * rnd()) * (1 - .22 * ss(0, .5, out[2]) * ss(.45, .8, el)), up = lerp(-.62, .34, ss(-.2, 1.2, el)) + (rnd() - .5) * .34;
    const fr = ss(0, .5, out[2]) * ss(.45, .8, el); // crown locks over the brow stand up and away instead of pointing at the viewer
    const d = V.nrm([out[0] * lerp(.9, 1.15, fr) + n[0] * .3 + (rnd() - .5) * .34, lerp(up, .95, fr), lerp(out[2] * .9 + n[2] * .3, .12, fr) + (rnd() - .5) * .34]); L.push([a, V.add(a, d, l), [n[0] * .012, .016 + .012 * top, n[2] * .012], .0205 + .008 * rnd()]); }
  for (const [x, tx, ty, r] of [[-.056, -.086, 1.692, .018], [-.040, -.058, 1.712, .019], [-.022, -.036, 1.694, .020], [-.004, -.010, 1.714, .019], [.014, .018, 1.690, .020], [.032, .046, 1.710, .019], [.050, .076, 1.690, .018], [-.064, -.098, 1.728, .016], [.064, .100, 1.730, .016]]) L.push([[x * .9, 1.830 - x * x * 5, .050 - x * x * 7], [tx, ty, .110 - tx * tx * 5.2], [x * .3, .024, .036], r]);
  const c = spikes(L); return p => sm(c(p), max(ell(p, [0, 1.755, -.016], [.083, .102, .1]), -(p[1] - 1.742 + max(-p[2], -.04) * .9)), .008); }
function hairSukuna() { seed = 8; const L = []; const N = 50;
  for (let i = 0; i < N; i++) { const el = Math.asin(lerp(.16, .99, (i + .5) / N)), az = i * 2.39996 + (rnd() - .5) * .3, a = scalp(az, el, .9), n = [sin(az) * cos(el), sin(el), cos(az) * cos(el)], back = ss(.3, -.8, n[2]), l = lerp(.055, .082, ss(.2, .9, el)) * (.8 + .4 * rnd());
    L.push([a, V.add(a, V.nrm([n[0] * .85 + (rnd() - .5) * .25, .52 + n[1] * .35 - back * .2, n[2] * .6 - .5 + (rnd() - .5) * .25]), l), [n[0] * .012, -.002, n[2] * .012 + .006], .0205 + .006 * rnd()]); }
  for (const [x, tx, ty, tz] of [[-.054, -.086, 1.850, .046], [-.034, -.052, 1.876, .062], [-.012, -.020, 1.886, .076], [.012, .022, 1.880, .080], [.034, .054, 1.874, .060], [.054, .084, 1.852, .044]]) L.push([[x, 1.802 - x * x * 4, .064 - x * x * 6], [tx, ty, tz], [x * .1, .006, .028], .0185]);
  const c = spikes(L); return p => sm(c(p), max(ell(p, [0, 1.752, -.015], [.0805, .1005, .098]), -(p[1] - 1.735 + max(-p[2], -.035) * 1.05)), .006); }

/* ---------- bodies: each part returns its own distance, so weights can follow the part ---------- */
const parts = {};
parts.gojo = p => {
  const x = abs(p[0]), i = p[0] >= 0 ? 0 : 1, q = p;
  let t = ell(q, [0, 1.365, -.002], [.182, .17, .124]); t = sm(t, cone(q, [-.135, 1.462, -.01], [.135, 1.462, -.01], .068, .068), .07); t = sm(t, ell(q, [x > 0 ? .075 * Math.sign(p[0]) : 0, 1.385, .058], [.085, .075, .062]), .05); t = sm(t, ell(q, [0, 1.16, 0], [.138, .2, .1]), .09); t = sm(t, ell(q, [0, .99, -.004], [.168, .15, .122]), .08);
  t = smax(t, .885 + .012 * sin(atan2(p[0], p[2]) * 3 + 1) - p[1], .012); t -= drape(p, .0055, [8, 4.5, 8]) + crease(p, [0, 1.13, 0], [.25, .97, 0], .0065, .085, 74) + crease(p, [.12 * (p[0] > 0 ? 1 : -1), 1.4, .04], V.nrm([p[0] > 0 ? .8 : -.8, .6, 0]), .005, .07, 80);
  if (p[2] > 0) t += .0042 * exp(-(((p[0] - .012) / .0036) ** 2)) * ss(.9, .93, p[1]) * ss(1.56, 1.52, p[1]);
  const cy = p[1] - 1.5 - p[2] * .18, cr = hypot(p[0], (p[2] + .008) * .93) - (.0815 - cy * .06), col = max(abs(cr) - .0058, cy - .094 + .02 * exp(-((p[0] / .02) ** 2)) * (p[2] > 0), -.03 - cy) - .002; t = min(sm(t, max(cone(p, [0, 1.45, -.012], [0, 1.535, -.012], .115, .082), p[1] - 1.53), .05), col);
  const arm = k => { const a = J.sh[k], e = J.el[k], w = J.wr[k], ax = V.nrm(V.sub(w, a)); let d = sm(ell(p, V.add(a, [0, -.012, 0]), [.074, .078, .072]), cone(p, a, e, .0665, .0555), .05); d = sm(d, cone(p, e, w, .055, .0445), .035); const end = V.dot(V.sub(p, w), V.nrm(V.sub(w, e))); d = smax(d, end + .006, .005); d -= .004 * ss(-.05, -.044, end) + crease(p, e, ax, .0085, .075, 96) + crease(p, V.mix(e, w, .7), ax, .0045, .08, 80) + crease(p, V.mix(a, e, .25), ax, .005, .07, 78) + drape(p, .0045, [9, 9, 9]); return d; };
  const leg = k => { const h = J.hj[k], n = J.kn[k], a = J.an[k]; let d = sm(cone(p, h, n, .1, .073), cone(p, n, V.add(a, [0, .01, 0]), .073, .0585), .04); d = smax(d, .062 - p[1], .01); d -= crease(p, n, [0, 1, .12], .0085, .085, 76) + crease(p, V.add(a, [0, .055, 0]), [0, 1, .3], .0095, .055, 120) + crease(p, V.add(h, [0, -.05, .04]), V.nrm([.4 * (k ? -1 : 1), 1, 0]), .007, .08, 70) + drape(p, .006, [8, 3.2, 8]); return d; };
  const L = leg(i); return { torso: t, pelvis: ell(p, [0, .955, -.004], [.152, .105, .108]), arm: arm(i), leg: L, foot: shoe(p, i), i, m: { torso: 1, pelvis: 2, arm: 1, leg: 2, foot: 3 } };
};
const shoe = (p, k, r = 1) => { const a = J.an[k], s = k ? -1 : 1, dx = p[0] - a[0], z = p[2] - a[2], yaw = -.1 * s, X = dx * cos(yaw) + z * sin(yaw), Z = z * cos(yaw) - dx * sin(yaw); let d = ell([X, p[1], Z], [0, .04, .055], [.045 * r, .05, .145]); d = sm(d, cone([X, p[1], Z], [0, .05, -.01], [0, .115, -.012], .046, .044), .04); d = smax(d, .004 - p[1], .006); return min(d, box([X - .001 * s, p[1] - .014, Z - .052], [.047 * r * (1 - .16 * abs((Z - .06) / .14) ** 2), .0135, .148], .012)); };
parts.sukuna = p => {
  const i = p[0] >= 0 ? 0 : 1, s = i ? -1 : 1, x = abs(p[0]);
  let t = ell(p, [0, 1.36, 0], [.188, .175, .128]); t = sm(t, cone(p, [-.14, 1.46, -.008], [.14, 1.46, -.008], .07, .07), .07); t = sm(t, ell(p, [.072 * s, 1.385, .06], [.088, .07, .062]), .045); t = sm(t, ell(p, [0, 1.16, .002], [.15, .2, .112]), .09); t = sm(t, max(cone(p, [0, 1.45, -.012], [0, 1.55, -.022], .115, .075), p[1] - 1.545), .05);
  // the open neck: a V, with a raised band along each edge
  const vy = clamp((1.545 - p[1]) / .3), edge = .088 * (1 - vy) + .004, inV = p[2] > -.02 && p[1] > 1.245 ? edge - x : -1, front = ss(-.03, .02, p[2]); t += .010 * ss(-.002, .006, inV) * front * (p[1] > 1.245); t -= .0085 * exp(-(((inV + .02) / .017) ** 4)) * front * ss(1.2, 1.25, p[1]);
  if (inV <= 0) t -= drape(p, .008, [7, 4, 7]) + crease(p, [0, 1.17, 0], [.35 * s, .93, 0], .009, .07, 66); else { t += .005 * exp(-((p[0] / .006) ** 2)) * ss(1.3, 1.34, p[1]); }
  let ob = max(hypot(p[0] / 1.24, (p[2] - .002)) - .1275, abs(p[1] - 1.068) - .066) - .006; ob -= .002 * sin(p[1] * 190); ob = min(ob, box(V.sub(p, [0, 1.07, -.155]), [.07, .055, .025], .02));
  const arm = k => { const a = J.sh[k], e = J.el[k], w = J.wr[k], ax = V.nrm(V.sub(w, a)); let d = sm(ell(p, V.add(a, [0, -.012, 0]), [.08, .084, .078]), cone(p, a, e, .078, .076), .05); d = sm(d, cone(p, e, V.mix(e, w, .8), .076, .068), .05); d -= crease(p, V.mix(a, e, .55), ax, .009, .11, 62) + drape(p, .008, [7, 7, 7]); return d; };
  const sl = k => { const e = J.el[k], w = J.wr[k], S = k ? -1 : 1, f = V.nrm(V.sub(w, e)), dn = V.nrm([-S * .55, -.83, -.06]), dnn = V.nrm(V.add(dn, f, -V.dot(dn, f))), n = V.cross(f, dnn), q = V.sub(p, V.mix(e, w, .45)), u = V.dot(q, f), v = V.dot(q, dnn), c = V.dot(q, n); let d = box([u - .012, v - .15 + .03 * (u / .12) ** 2, c], [.135, .19 - .035 * ss(0, -.14, u), .03 + .03 * ss(.2, -.02, v)], .028); d -= .011 * sin(u * 42 + noise(u * 9, v * 5, k) * 4) * ss(.02, .28, v) + drape(p, .006); d = smax(d, -(box([u - .15, v - .14, c], [.045, .165, .018 + .025 * ss(.2, 0, v)], .015)), .006); return d; };
  const leg = k => { const h = J.hj[k], S = k ? -1 : 1, y = p[1], u = clamp((1.02 - y) / .92), cx = lerp(.07, .165, u) * S, cz = lerp(0, .0, u), rx = lerp(.108, .165, u ** .8), rz = lerp(.118, .19, u ** .85), X = (p[0] - cx) / rx, Z = (p[2] - cz) / rz, an = atan2(X, Z), r = hypot(X, Z); let d = (r - 1) * min(rx, rz); const pl = abs(((an / (2 * PI) * 15 + 99 + .35 * noise(an * 2, y * 3, k)) % 1) - .5) * 2; d -= (.019 * (pl - .5)) * ss(.0, .5, u) + drape(p, .012, [5, 2.4, 5]); d = max(d * .8, y - 1.06, .075 + .014 * sin(an * 3 + k) - y); return smax(d, -max((r - .86) * rx, y - .3), .012); };
  return { torso: t, obi: ob, arm: arm(i), slv: sl(i), leg: leg(i), pelvis: 9, foot: tabi(p, i), i, inV: inV * front, m: { torso: inV > .002 && p[2] > 0 ? 0 : abs(inV + .02) < .0185 && p[2] > -.03 && p[1] > 1.2 ? 4 : 1, obi: 4, arm: 1, slv: 1, leg: 2, pelvis: 2, foot: 3 } };
};
const tabi = (p, k) => { const a = J.an[k], dx = p[0] - a[0] * 1.08, z = p[2] - a[2]; let d = sm(ell([dx, p[1], z], [0, .042, .06], [.04, .036, .125]), cone([dx, p[1], z], [0, .05, -.01], [0, .16, -.01], .036, .036), .04); d = smax(d, .018 - p[1], .006); return min(d, box([dx, p[1] - .011, z - .055], [.046, .011, .135], .01)); };
parts.giant = p => {
  const i = p[0] >= 0 ? 0 : 1, s = i ? -1 : 1, X = [abs(p[0]), p[1], p[2]];
  let t = ell(p, [0, 1.38, -.01], [.215, .17, .14]); t = sm(t, ell(X, [.1, 1.475, -.03], [.12, .07, .085]), .05); t = sm(t, ell(X, [.088, 1.395, .078], [.098, .07, .062]), .022); t = sm(t, ell(X, [.15, 1.3, -.03], [.06, .14, .085]), .04); t = sm(t, ell(p, [0, 1.14, 0], [.142, .2, .1]), .06); for (const y of [1.265, 1.2, 1.135, 1.065]) t = sm(t, ell(X, [.034, y, .088 - (1.2 - y) * .04], [.033, .03, .026]), .012); t = sm(t, ell(X, [.1, 1.13, .052], [.04, .09, .045]), .02); t = sm(t, ell(X, [.09, 1.42, -.1], [.09, .11, .05]), .03); t += .006 * exp(-((p[0] / .01) ** 2)) * (p[2] > 0 ? 1 : 1.4); t = sm(t, cone(p, [0, 1.47, -.03], [0, 1.62, 0], .115, .066), .06);
  const arm = k => { const a = J.sh[k], e = J.el[k], w = J.wr[k], S = k ? -1 : 1, o = V.nrm([S * .7, .7, 0]); let d = ell(p, V.add(a, [S * .025, .005, 0]), [.098, .098, .095]); d = sm(d, cone(p, a, e, .068, .05), .03); d = sm(d, ell(p, V.add(V.mix(a, e, .55), [0, 0, .035]), [.056, .07, .05]), .02); d = sm(d, ell(p, V.add(V.mix(a, e, .55), [0, 0, -.038]), [.055, .075, .045]), .02); d = sm(d, cone(p, e, w, .058, .037), .03); d = sm(d, ell(p, V.add(V.mix(e, w, .25), V.add([0, 0, .012], o, .012)), [.058, .064, .052]), .02); return d; };
  const leg = k => { const h = J.hj[k], n = J.kn[k], a = J.an[k], S = k ? -1 : 1; let d = cone(p, h, n, .108, .062); d = sm(d, ell(p, V.add(V.mix(h, n, .5), [S * .03, 0, .04]), [.066, .17, .06]), .03); d = sm(d, ell(p, V.add(V.mix(h, n, .72), [-S * .035, 0, .045]), [.042, .085, .045]), .02); d = sm(d, ell(p, V.add(n, [0, .005, .04]), [.036, .042, .03]), .02); d = sm(d, cone(p, n, a, .056, .036), .03); d = sm(d, ell(p, V.add(V.mix(n, a, .28), [S * .012, 0, -.035]), [.058, .13, .058]), .025); return d; };
  const foot = min(sm(ell([p[0] - J.an[i][0], p[1], p[2]], [0, .035, .05], [.052, .04, .14]), cone(p, J.an[i], V.add(J.an[i], [0, .06, 0]), .044, .038), .04), 9);
  const an = atan2(p[0], p[2]), u = clamp((1.03 - p[1]) / .5), ring = hypot(p[0] / 1.2, p[2]) - (.13 + u * .085 + .016 * sin(an * 11 + noise(an * 3, p[1] * 4, 1) * 3) * u); let sk = max(abs(ring) - .009, p[1] - 1.035, .56 + .07 * sin(an * 5) - p[1]); sk = min(sk, max(abs(hypot(p[0] / 1.2, p[2]) - .135) - .018, abs(p[1] - 1.02) - .032));
  return { torso: t, arm: arm(i), leg: leg(i), pelvis: ell(p, [0, .96, -.01], [.16, .11, .12]), foot: max(foot, .002 - p[1]), hemp: sk, i, m: { torso: 0, arm: 0, leg: 0, pelvis: 0, foot: 0, hemp: 4 } };
};
const KEYS = ['torso', 'obi', 'pelvis', 'arm', 'slv', 'leg', 'foot', 'hemp'], BLEND = { arm: .022, leg: .02, pelvis: .02 };
function bodyF(name) { const P = parts[name]; return p => { const o = P(p); let d = o.torso; if (o.obi !== undefined) d = min(d, o.obi); d = sm(d, o.arm, name === 'giant' ? .04 : .024); if (o.slv !== undefined) d = sm(d, o.slv, .012); let l = o.leg; const o2 = { ...o }; { const m = [-p[0], p[1], p[2]], q = abs(p[0]) < .06 && p[1] < 1.05 ? P(m).leg : 9; l = sm(l, q, .012); } l = sm(l, o.pelvis, .03); d = min(d, l); d = name === 'giant' ? sm(d, o.foot, .02) : min(d, o.foot); if (o.hemp !== undefined) d = min(d, o.hemp); if (name === 'giant') d = min(sm(min(o.torso, 9), l, .05), d); return d; }; }
function weights(name, p) {
  const o = parts[name](p), k = o.i, W = new Float32Array(18); let lo = 9; for (const q of KEYS) if (o[q] !== undefined) lo = min(lo, o[q]); let tot = 0; const add = (b, w) => { W[b] += w; tot += w; };
  const y = p[1], torso = w => { const a = ss(1.02, 1.12, y), b = ss(1.17, 1.29, y), c = ss(1.485, 1.55, y) * ss(.13, .08, hypot(p[0], p[2])); add(0, w * (1 - a)); add(1, w * a * (1 - b)); add(2, w * a * b * (1 - c)); add(3, w * a * b * c); };
  const chain = (a, e, c) => { const [, h1] = seg(p, a, e), u1 = V.nrm(V.sub(e, a)), u2 = V.nrm(V.sub(c, e)), bis = V.nrm(V.add(u1, u2)); return { up: V.dot(V.sub(p, a), u1), j: V.dot(V.sub(p, e), bis), end: V.dot(V.sub(p, c), u2) }; };
  for (const q of KEYS) { if (o[q] === undefined) continue; const w = exp(-(o[q] - lo) / .012); if (w < .02) continue;
    if (q === 'torso' || q === 'obi') q === 'obi' ? (add(0, w * .45), add(1, w * .55)) : torso(w);
    else if (q === 'pelvis') add(0, w);
    else if (q === 'arm') { const c = chain(J.sh[k], J.el[k], J.wr[k]), a = ss(-.055, .06, c.up), f = ss(-.05, .05, c.j); add(2, w * (1 - a)); add(B.ua[k], w * a * (1 - f)); add(B.fa[k], w * a * f); }
    else if (q === 'slv') { const f = V.nrm(V.sub(J.wr[k], J.el[k])), S = k ? -1 : 1, dn = V.nrm([-S * .55, -.83, -.06]), r = V.sub(p, J.el[k]), v = V.dot(V.sub(r, f.map(c => c * V.dot(r, f))), dn), h = ss(.0, .16, v); add(B.fa[k], w * (1 - h)); add(B.slv[k], w * h); }
    else if (q === 'leg') { const c = chain(J.hj[k], J.kn[k], J.an[k]), a = ss(-.03, .09, c.up), f = ss(-.06, .06, c.j); add(0, w * (1 - a)); add(B.th[k], w * a * (1 - f)); add(B.sh[k], w * a * f); }
    else if (q === 'foot') { const f = ss(.13, .085, y); add(B.ft[k], w * f); add(B.sh[k], w * (1 - f)); }
    else if (q === 'hemp') { const h = ss(1.0, .7, y); add(0, w * (1 - h)); add(17, w * h * .35); add(B.th[k], w * h * .65 * ss(0, .06, abs(p[0]))); add(17, w * h * .65 * (1 - ss(0, .06, abs(p[0])))); } }
  const ix = [...W.keys()].sort((a, b) => W[b] - W[a]).slice(0, 4), s = ix.reduce((a, i) => a + W[i], 0); return [ix, ix.map(i => W[i] / s), KEYS.filter(q => o[q] !== undefined).reduce((a, q) => o[q] < o[a] ? q : a, 'torso'), o];
}

/* ---------- surface nets in a narrow band ---------- */
function mesh(f, lo, hi, cell) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), K = 6, D = new Float32Array(n[0] * n[1] * n[2]).fill(1), at = (i, j, k) => (k * n[1] + j) * n[0] + i, P = (i, j, k) => [lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell];
  for (let k = 0; k < n[2]; k += K) for (let j = 0; j < n[1]; j += K) for (let i = 0; i < n[0]; i += K) { const d = f(P(i + K / 2, j + K / 2, k + K / 2)); const near = abs(d) < cell * K * 1.35 + .012; if (!near && d > 0) continue; for (let c = k; c < min(k + K, n[2]); c++) for (let b = j; b < min(j + K, n[1]); b++) for (let a = i; a < min(i + K, n[0]); a++) D[at(a, b, c)] = near ? f(P(a, b, c)) : -1; }
  const id = new Int32Array(D.length).fill(-1), pos = [], nor = [], I = [], C = [...Array(8).keys()].map(q => [q & 1, q >> 1 & 1, q >> 2]), E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  const grad = (p, e) => V.nrm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) { const v = C.map(c => D[at(i + c[0], j + c[1], k + c[2])]); let m = 0; for (const q of v) m += q < 0; if (!m || m === 8) continue; let a = [0, 0, 0], c = 0; for (const [x, y] of E) if (v[x] < 0 !== v[y] < 0) { const t = v[x] / (v[x] - v[y]); a = V.add(a, V.mix(C[x], C[y], t)); c++; } let p = [lo[0] + (i + a[0] / c) * cell, lo[1] + (j + a[1] / c) * cell, lo[2] + (k + a[2] / c) * cell]; for (let q = 0; q < 2; q++) { const g = grad(p, cell * .4); p = V.add(p, g, -clamp(f(p), -cell, cell) * .75); } id[at(i, j, k)] = pos.length; pos.push(p); nor.push(grad(p, cell * .55)); }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const a = D[at(i, j, k)] < 0; for (let x = 0; x < 3; x++) { const o = [0, 0, 0]; o[x] = 1; const b = D[at(i + o[0], j + o[1], k + o[2])] < 0; if (a === b) continue; const u = [0, 0, 0], w = [0, 0, 0]; u[(x + 1) % 3] = 1; w[(x + 2) % 3] = 1; const g = (s, t) => id[at(i - u[0] * s - w[0] * t, j - u[1] * s - w[1] * t, k - u[2] * s - w[2] * t)], q = [g(0, 0), g(1, 0), g(1, 1), g(0, 1)]; if (min(...q) < 0) continue; a ? I.push(q[0], q[1], q[2], q[0], q[2], q[3]) : I.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  return { pos, nor, I };
}

/* ---------- write ---------- */
const chunks = [], head = []; let off = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; chunks.push(b, Buffer.alloc(pad)); const o = off; off += b.length + pad; return o; };
function emit(name, m, mat, wt) {
  const N = m.pos.length, lo = [0, 1, 2].map(i => min(...[m.pos.reduce((a, p) => min(a, p[i]), 9)])), hi = [0, 1, 2].map(i => m.pos.reduce((a, p) => max(a, p[i]), -9)), P = new Uint16Array(N * 4), Q = new Int8Array(N * 4), ix = new Uint8Array(N * 4), w = new Uint8Array(N * 4);
  m.pos.forEach((p, i) => { for (let k = 0; k < 3; k++) { P[i * 4 + k] = Math.round((p[k] - lo[k]) / (hi[k] - lo[k]) * 65535); Q[i * 4 + k] = Math.round(m.nor[i][k] * 127); } const e = mat(p, i); P[i * 4 + 3] = Math.round(clamp(e[1] ?? 0) * 65535); Q[i * 4 + 3] = e[0]; if (wt) { const [a, b] = wt(p); let s = 0; for (let k = 0; k < 4; k++) { ix[i * 4 + k] = a[k]; w[i * 4 + k] = k ? Math.round(b[k] * 255) : 0; s += w[i * 4 + k]; } w[i * 4] = 255 - s; } });
  const e = { name, n: N, lo, hi, p: put(P), q: put(Q), i: put(Int32Array.from(m.I, (v, k) => v - (k ? m.I[k - 1] : 0))), count: m.I.length }; if (wt) { e.ix = put(ix); e.w = put(w); } head.push(e); console.log(name, N, 'verts', m.I.length / 3, 'tris');
}
const t0 = Date.now(), only = process.argv[3];
for (const [n, c, b] of [['gojo', .0078, .72], ['sukuna', .0085, .8], ['giant', .0085, .74]]) { const m = mesh(bodyF(n), [-b, -.02, -.3], [b, 1.68, .34], c); emit(n, m, p => { const w = weights(n, p); return [w[3].m[w[2]], 0]; }, p => weights(n, p)); }
const HB = [[-.16, 1.5, -.18], [.16, 1.93, .18]];
{ const f = face({ jaw: .95, neck: .98 }), g = p => max(f(p), 1.505 - p[1]); emit('gojo.head', mesh(g, ...HB, .0042), () => [0]); const f2 = face({ jaw: 1.35, neck: .95, trap: 1 }), g2 = p => max(f2(p), 1.505 - p[1]); emit('sukuna.head', mesh(g2, ...HB, .0042), () => [0]); }
{ const L = [[-.24, 1.58, -.26], [.24, 2.0, .24]]; const tip = p => ss(.09, .19, hypot(p[0], (p[1] - 1.75) * .9, p[2])); emit('gojo.hair', mesh(hairGojo(), ...L, .0046), p => [0, tip(p)]); emit('sukuna.hair', mesh(hairSukuna(), ...L, .0046), p => [0, tip(p)]); }
{ // the giant's head: no eyes, two pairs of wings where they would be
  const base = face({ jaw: 1.35, neck: 1.3 }); const wing = [[.16, 1.80, -.05, .03], [.205, 1.755, -.09, .026], [.17, 1.70, -.08, .022]].map(([x, y, z, r]) => [x, y, z, r]); const f = p => { const x = abs(p[0]); let d = sm(base(p), ell([x, p[1], p[2]], [.03, 1.715, .088], [.026, .02, .016]), .02); for (const [a, y, z, r] of wing) for (let k = 0; k < 4; k++) { const u = k / 3, q = [x, p[1], p[2]], a0 = [.03 + u * .01, 1.722, .088], b = [a * (1 - u * .28), y + .03 - u * .045, z - u * .03]; const m = V.add(V.mix(a0, b, .5), [.03, .012, .05]); d = min(d, sm(cone(q, a0, m, .011, r * .55), cone(q, m, b, r * .55, .002), .01)); } d = min(d, sm(cone(p, [0, 1.83, -.06], [0, 1.74, -.2], .022, .02), cone(p, [0, 1.74, -.2], [0, 1.55, -.25], .02, .003), .02)); return max(d, 1.505 - p[1]); };
  emit('giant.head', mesh(f, [-.24, 1.48, -.3], [.24, 1.95, .18], .006), () => [0]); }
for (const s of ['relax', 'fist', 'open', 'sign']) for (const k of [0, 1]) { const h = hand(s, k ? -1 : 1), lo = [-.06, k ? -.12 : -.06, -.1], hi = [.24, k ? .06 : .12, .04]; emit(`hand.${s}.${k}`, mesh(h.f, lo, hi, h.cell), () => [0]); }
const json = Buffer.from(JSON.stringify({ J, parts: head })), pad = (4 - json.length % 4) % 4, len = Buffer.alloc(4); len.writeUInt32LE(json.length + pad);
const out = Buffer.concat([len, json, Buffer.alloc(pad, 32), ...chunks]); const zip = gzipSync(out, { level: 9 }); writeFileSync(process.argv[2] || 'animations/gojo-vs-sukuna/fighters.bin', zip); console.log((zip.length / 1e6).toFixed(2), 'MB on disk'); console.log((out.length / 1e6).toFixed(2), 'MB', ((Date.now() - t0) / 1000).toFixed(0), 's');
