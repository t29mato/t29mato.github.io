import { THREE, World, Surfer, crowd, track, camera, clamp, lerp, smooth, rng, range } from '../lib/sea.js';
import { createPlayer } from '../lib/player.js';
import { narration, seaSound } from '../lib/sound.js';
const SPEECH = [[0.5,10.3],[11.3,20.3],[21.3,34.5],[38.3,44.3],[45.3,52.5],[53.5,64.4],[65.5,75.8],[76.8,81.2],[83.8,96.5],[102.8,111.5],[112.8,121.9],[122.9,129.7],[131.9,140.2]];

const root = document.getElementById('player'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HEADS = [0, 1000];
const chapters = [
  { d: 10.8, clock: '09:50', title: 'Ten minutes on the sand', text: 'Two days before a typhoon, forecast 1.5 m, forty-odd people already out. That was all I checked. I never looked at the current.' },
  { d: 10, clock: '10:00', title: 'Straight out from the middle', text: 'Five hundred metres of open water to the headland on either side. It looked like the safest place on the beach, which is why I chose it.' },
  { d: 17, clock: '10:00 to 10:10', title: 'Ten minutes, no ground gained', text: 'The pack was about 15 m further out and I never closed it. Set after set broke between us with no lull. Zero metres seaward; four hundred metres north.' },
  { d: 7, clock: '10:10', title: 'I look up: 30 m from the blocks', text: 'The tetrapods that had been half a kilometre away were right there. I had been sitting in a current for ten minutes without noticing it.' },
  { d: 8.2, clock: '10:10', title: 'Fifteen seconds south, and now 20 m', text: 'I turned and paddled hard away from the headland. It did not feel like progress, so I looked back. I had lost ten metres.' },
  { d: 12, clock: '10:11', title: 'Fifteen seconds toward the beach: 10 m', text: 'New plan, get to the sand. It only brought the headland closer, with 1.5 m waves breaking on the blocks without a pause. I thought I was going to die here.' },
  { d: 11.3, clock: '10:11', title: 'Last option: turn out to sea', text: 'Water beside a headland almost always drains seaward. The waves might just push me back onto the rocks, but there was nothing else left to try.' },
  { d: 7, clock: '10:12', title: 'Out in seconds', text: 'The rip did in under a minute what I had failed to do in ten: straight out, to the seaward corner of the head.' },
  { d: 19, clock: '10:12 to 10:13', title: 'Carried around the head', text: 'Before I could think, the current took me north along the seaward face. Heavy waves were breaking on both sides of me and exploding on the blocks. If one had caught me, it would have put me into them. None did.' },
  { d: 10, clock: '10:13 to 10:14', title: 'The far side drains out too', text: 'I could not go straight in. The water beside the blocks was running seaward here as well, so I kept working away from the headland until it let go.' },
  { d: 10.1, clock: '10:14 to 10:15', title: 'Then, and only then, in', text: 'About 300 m along, the water finally let me choose a direction. I paddled as hard as I ever have and stood up on the sand.' },
  { d: 9, clock: 'Afterwards', title: 'It was not just me', text: 'Both friends I had paddled out with went through the same thing separately, and each had thought they were going to die.' },
  { d: 13, clock: '09:50 again', title: 'What was visible the whole time', text: 'The same ten minutes on the sand. Pick one person, pick a fixed mark, count thirty seconds. Everyone out there is moving north.' }
];
const S0 = []; { let a = 0; for (const c of chapters) { S0.push(a); a += c.d; } S0.push(a); }

/* ---------- coast ---------- */
const shoreZ = x => { const c = 500 + 1000 * Math.round((x - 500) / 1000), t = clamp((x - c) / 500, -1, 1); return 325 - 25 * t * t; };
const TAB = [[-400, 16], [-150, 13], [40, 10], [110, 7.6], [150, 5.6], [176, 3.9], [192, 2.5], [204, 1.9], [214, 1.95], [228, 2.6], [250, 2.75], [272, 1.95], [292, 1.15], [310, .55], [325, 0], [341, -1.5], [355, -2.4]];
const tab = z => { if (z <= TAB[0][0]) return 16; for (let i = 1; i < TAB.length; i++) if (z <= TAB[i][0]) { const a = TAB[i - 1], b = TAB[i]; return lerp(a[1], b[1], (z - a[0]) / (b[0] - a[0])); } return -2.4; };
const rect = (x, z, a, b, c, d) => { const dx = Math.max(a - x, 0, x - b), dz = Math.max(c - z, 0, z - d); return Math.hypot(dx, dz); };
const depth = (x, z) => { const k = smooth(120, 250, z); let d = tab(z + (325 - shoreZ(x)) * k); if (z < 200 && z > 90) for (const h of HEADS) d = Math.max(d * lerp(.3, 1, smooth(0, 17, rect(x, z, h - 64, h + 64, 132, 194))), Math.min(d, 1.3)); return d; };
// distance outside the structure footprint
const parts = (x, z, h) => ({ head: rect(x, z, h - 50, h + 50, 146, 196), trunk: rect(x, z, h - 25, h + 25, 190, 355), apron: rect(x, z, h - 64, h + 64, 132, 194) });
const skirt = (x, z, h) => rect(x, z, h - 56, h + 56, 190, 204);
const near = (x, z) => { let d = 1e9; for (const h of HEADS) { const p = parts(x, z, h); d = Math.min(d, p.head, p.trunk, p.apron, skirt(x, z, h)); } return d; };
const mound = (x, z) => { let y = -9; for (const h of HEADS) { const t = Math.max(Math.abs(x - h) - 7, 178 - z, 0), c = rect(x, z, h - 34, h + 34, 158, 188); y = Math.max(y, 3.6 - Math.max(0, t - 0) * .24, 3.9 - Math.max(0, c) * .3); } return y; };
const ground = (x, z) => { let y = -depth(x, z); if (z > 351) { const u = smooth(351, 367, z); y = lerp(y, 5.6 + 1.1 * Math.sin(x * .05) * Math.sin(z * .12), u); if (z > 389) y = lerp(y, 4.6, smooth(389, 407, z)); } return Math.max(y, z < 359 ? mound(x, z) : -9); };

function start() {
  const world = new World({
    canvas: root.querySelector('canvas.view'), labels: root.querySelector('.labels'),
    look: { sun: [.55, .5, -.62], zenith: '#456473', horizon: '#a9b8b8', sunColor: '#ffeccb', sunPower: 2.3, hemi: 1.7, fog: .00062, deep: '#173f45', shallow: '#5f7d70', glow: '#3d6f62', silt: '#8d8a6b', fill: 1.1, cloud: .72, exposure: .95 },
    bounds: { x0: -520, x1: 1400, z0: -60, z1: 356 }, cell: 3, depth,
    solid: (x, z) => HEADS.some(h => { const p = parts(x, z, h); return p.head < 8 || p.trunk <= 0; }) ? 1 : 0,
    churn: (x, z) => { let k = 0; for (const h of HEADS) { const p = parts(x, z, h); k = Math.max(k, smooth(30, 8, p.head) * 1, smooth(9, 0, p.trunk) * .6); } return k; },
    // Off the north head the sets stand up and break hard, right onto the armour. I passed
    // between two of them: the crests break ahead of me, then behind me, and always just inshore.
    heavy: (x, z) => { const f = smooth(122, 88, Math.abs(x)) * smooth(60, 100, z) * smooth(200, 150, z); return [1 + .75 * f, Math.max(smooth(119, 126, z) * smooth(140, 132, z), smooth(76, 92, z) * smooth(140, 132, z) * smooth(55, 45, Math.abs(x - 3))) * smooth(88, 72, Math.abs(x))]; },
    period: 10, H0: 1.75, sx: -.2,
    xs: [...range(-3600, -560, 160), ...range(-520, -170, 6), ...range(-166, 170, 2.5), ...range(174, 620, 5), ...range(630, 1400, 10), ...range(1500, 4600, 180)],
    zs: [...range(-4200, -500, 140), ...range(-460, 60, 11), ...range(66, 150, 2.6), ...range(151, 345, 1.05)]
  });

  world.land([...range(-3600, -600, 150), ...range(-560, -90, 9), ...range(-86, 86, 2.2), ...range(92, 900, 9), ...range(906, 1094, 3), ...range(1110, 1500, 15), ...range(1600, 4600, 160)], [...range(120, 385, 2.2), ...range(391, 475, 7), ...range(505, 1200, 90)], ground, (c, x, y, z) => {
    if (z < 358 && mound(x, z) > -depth(x, z) + .1) return c.set(y > 3.35 ? '#b9b5a8' : '#3d3a34');
    if (z < 361) return c.set('#d9c9a2').lerp(new THREE.Color('#b9a67c'), smooth(4, 0, y));
    if (z < 385) return c.set('#c2b487').lerp(new THREE.Color('#7f8f5c'), .35 + .4 * Math.abs(Math.sin(x * .21 + z)));
    if (z < 421) return c.set('#5c6b46'); if (z < 431) return c.set('#8c8c88'); return c.set('#8a9468');
  });
  const r = rng(21), pines = []; for (let x = -1100; x < 2100; x += 7.5) for (let k = 0; k < 2; k++) { const z = 393 + k * 12 + r() * 9; pines.push({ x: x + r() * 6, y: ground(x, z) - .2, z, s: .85 + r() * .6 }); }
  world.pines(pines);
  const blocks = [], tint = ['#a5a197', '#8f8b81', '#b1ada2', '#7c786f'];
  const put = (x, z, y, s) => blocks.push({ x: x + (r() - .5) * 1.1, y, z: z + (r() - .5) * 1.1, s: s * (.92 + r() * .16), rx: r() * 6, ry: r() * 6, rz: r() * 6, c: tint[Math.floor(r() * 4)] });
  for (const h of HEADS) {
    const step = h ? 3.9 : 2.75, sz = h ? 2.1 : 1.6;
    for (let x = h - 64; x <= h + 64; x += step) for (let z = 133; z <= 158; z += step) put(x, z, lerp(-1.2, 2.9, smooth(133, 157, z)) + r() * .5, sz);
    for (const s of [-1, 1]) for (let o = 38; o <= 64; o += step) for (let z = 158; z <= 197; z += step) put(h + s * o, z, lerp(2.7, -1.2, smooth(40, 63, o)) + r() * .5, sz);
  }
  world.tetrapods(blocks);
  // sparse blocks along the trunk's foot
  const rub = []; for (const h of HEADS) for (const q of [-1, 1]) for (let z = 197; z < 318; z += 1.7) for (let o = 9; o < 25; o += 2.3) { const x = h + q * (o + r() * 1.4), zz = z + r() * 1.4; rub.push({ x, y: mound(x, zz) + .05 + r() * .3, z: zz, s: .85 + r() * .75, rx: r() * 6, ry: r() * 6, rz: r() * 6, c: tint[Math.floor(r() * 4)] }); }
  for (const h of HEADS) for (let k = 0; k < 230; k++) { const q = r() < .5 ? -1 : 1, x = h + q * (22 + r() * 34), z = 189 + r() * 17; rub.push({ x, y: mound(x, z) + r() * .3, z, s: .95 + r() * .8, rx: r() * 6, ry: r() * 6, rz: r() * 6, c: tint[Math.floor(r() * 4)] }); }
  world.boulders(rub);

  const sp = []; for (const h of HEADS) { for (let x = -62; x <= 62; x += 6.5) sp.push([h + x, 131, 0, -.6]); for (const s of [-1, 1]) { for (let z = 138; z < 196; z += 8) sp.push([h + s * 65, z, s * .7, 0]); for (let z = 204; z < 300; z += 9) sp.push([h + s * 22, z, s * .5, 0]); } }
  world.spray(sp, 90, 1.25);
  const burst = []; for (let x = -66; x <= 66; x += 3.6) burst.push([x, 130.5, 0, -.9]); world.spray(burst, 260, 2.1, 3.2, .62, .8); world.spray(burst, 34, 1.75, 3.1, 8, .62);

  const teal = '#7ff0ff', rip = '#ff7a4d';
  const flow = world.currents([
    ...[200, 218, 238, 260, 284].map((z, i) => ({ pts: range(-60, 1150, 60).reverse().map(x => [x + 85, z + 3 * Math.sin(x / 210 + i) - 14 * smooth(120, 0, x)]), v: 6, gap: 30, c: teal, s: 1.05 })),
    { pts: [[40, 296], [38, 262], [42, 236], [54, 219], [70, 209], [82, 192], [88, 168], [88, 142], [76, 124], [40, 112], [0, 108], [-44, 112], [-78, 126], [-96, 146]], v: 13, gap: 13, c: rip, s: .95 },
    { pts: [[-44, 296], [-50, 262], [-60, 236], [-74, 214], [-84, 192], [-92, 168], [-104, 142], [-120, 118]], v: 10, gap: 14, c: rip, s: .85 },
    { pts: [[950, 296], [946, 250], [928, 212], [914, 188], [910, 160], [916, 132]], v: 10, gap: 15, c: rip, s: .85 },
    ...[210, 240, 276].map(z => ({ pts: range(-900, -150, 60).reverse().map(x => [x, z]), v: 6, gap: 34, c: teal, s: 1 }))
  ]);

  /* ---------- the surfer ---------- */
  const P = [
    [[500, 343], [500, 341]], [[500, 303], [499, 288], [496, 272]],
    [[496, 272], [480, 238], [440, 215], [385, 210], [320, 208], [250, 208], [170, 207], [94, 207]],
    [[94, 207], [92, 207]], [[92, 207], [86, 207], [80, 207]], [[80, 207], [73, 211], [64, 214.5], [52, 214.5]],
    [[52, 214.5], [55, 216], [64, 216], [76, 207], [82, 193]], [[82, 193], [87, 174], [89, 155], [86, 138]],
    [[86, 138], [80, 118], [64, 109], [36, 105], [2, 103], [-46, 102], [-74, 104], [-94, 118], [-102, 146]],
    [[-102, 146], [-117, 163], [-146, 180], [-200, 190], [-250, 198], [-285, 204]], [[-285, 204], [-292, 236], [-298, 270], [-303, 304], [-305, 326]], [[-305, 326], [-305, 326]], [[500, 341], [500, 341]]
  ];
  const along = (p, u) => { const f = clamp(u) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(f)), a = f - k; const q = i => p[clamp(i, 0, p.length - 1)], cr = j => { const [A, B, C, D] = [q(k - 1)[j], q(k)[j], q(k + 1)[j], q(k + 2)[j]]; return .5 * (2 * B + (C - A) * a + (2 * A - 5 * B + 4 * C - D) * a * a + (3 * B - A - 3 * C + D) * a * a * a); }; return [cr(0), cr(1)]; };
  const chAt = t => { let i = chapters.length - 1; while (i && t < S0[i]) i--; return i; };
  const pos = t => { const i = chAt(t); return along(P[i], (t - S0[i]) / chapters[i].d); };
  const full = []; for (let i = 1; i < 11; i++) for (let k = 0; k <= 22; k++) if (k || i === 1) full.push({ p: along(P[i], k / 22), t: S0[i] + chapters[i].d * k / 22 });
  const yawT = track([[0, 0], [S0[3], 0], [S0[3] + 2, 1.35], [S0[4], 1.2], [S0[4] + 1.2, -1.45], [S0[4] + 5.5, -1.5], [S0[4] + 7, -2.6], [S0[5] + 1.2, -3.1], [S0[5] + 8.5, -3.2], [S0[6] + 1.8, -.35], [S0[7], -.15], [S0[8], .1], [S0[8] + 3, 1.2], [S0[8] + 9, 1.5], [S0[9], 2.1], [S0[9] + 9, 1.6], [S0[10] + 1.5, 3], [S0[11], 3.1]]);
  const me = new Surfer(world, { suit: '#182327', trim: '#ffb51f', board: '#fffaf0' });
  const pack = crowd(world, 42), CR = Array.from({ length: 42 }, (_, i) => ({ x: 140 + (i * 167) % 740, z: 180 + (i * 97) % 14, y: (r() - .5) * .9 }));
  const PICK = CR.reduce((b, q, n) => Math.abs(q.x - 496) < Math.abs(CR[b].x - 496) ? n : b, 0);
  const T1 = S0[1], T3 = S0[3], drift = t => t < T1 ? 3.4 * t : t < T3 ? 3.4 * T1 + 336 * (t - T1) / (T3 - T1) : 3.4 * T1 + 336 + 3 * (t - T3);
  const trail = world.ribbon('#ffb51f', 4), link = world.ribbon('#ffffff', 2.5, 4), fr1 = world.ribbon('#ffe9b8', 3, 14), fr2 = world.ribbon('#bff0e6', 3, 14), mark = world.ribbon('#ffb51f', 3);
  const wob = (ox, oz) => full.map((q, i) => { const w = Math.sin(i / full.length * Math.PI); return [q.p[0] + ox * w, q.p[1] + oz * w]; });
  const F1 = wob(20, 9), F2 = wob(-22, -9);

  const S = i => S0[i];
  const cam = camera([
    { t: 0, a: [512, 7.4, 371, 470, 0, 205, 36], b: [506, 7, 367, 455, 0, 200, 27] },
    { t: S(1), on: pos, a: [3.5, 3.4, 13, 0, .6, -8, 42], b: [6, 2.6, 9, -1, .8, -14, 42] },
    { t: S(2), a: [505, 26, 340, 470, 0, 190, 44], b: [450, 60, 330, 330, 0, 190, 46] },
    { t: S(2) + 6, on: pos, a: [30, 60, 100, -30, 0, -8, 42], b: [26, 17, 38, -26, 0, -12, 42] },
    { t: S(3), on: pos, a: [9.5, 1.7, 3, -22, 1.6, -7, 46], b: [6.5, 1.5, 2.2, -22, 1.8, -8, 40] },
    { t: S(4), on: pos, a: [7.5, 2.1, -4, -14, .8, 2, 48], b: [6, 1.9, -3.6, -14, 1, 1, 46] },
    { t: S(5), on: pos, a: [15, 5, 11, -13, .4, -6, 46], b: [7.5, 2.7, 7, -13, 1, -6, 52] },
    { t: S(6), on: pos, a: [-5, 2.3, 9, 4, .8, -14, 48], b: [-7, 3.4, 11, 5, .6, -16, 46] },
    { t: S(7), a: [150, 46, 268, 62, 0, 172, 44], b: [156, 60, 230, 50, 0, 150, 44] },
    { t: S(8), on: pos, a: [17, 5.5, -10, -10, .5, 6, 50], b: [13, 2.6, -7, -12, 1.2, 9, 50] },
    { t: S(8) + 5.2, on: pos, a: [4.5, 2.2, -10, -5, 2.2, 14, 54], b: [3.5, 1.8, -8, -7, 3, 14, 50] },
    { t: S(8) + 10.4, on: pos, a: [-9, 2.4, 8, 12, 1.2, -12, 56], b: [-8, 2, 7, 12, 1.4, -8, 52] },
    { t: S(8) + 13.2, on: pos, a: [-10, 2.8, -6, 18, 2.6, 9, 48], b: [-13, 4.6, -8, 24, 3.4, 17, 46] },
    { t: S(9), a: [-215, 85, 330, -140, 0, 180, 46], b: [-245, 70, 320, -205, 0, 188, 46] },
    { t: S(10), on: pos, a: [6, 4, -14, 0, .5, 14, 42], b: [10, 3, 9, 0, .9, -6, 44] },
    { t: S(11), a: [90, 260, 560, 105, 0, 215, 50], b: [100, 330, 660, 105, 0, 222, 54] },
    { t: S(12), a: [512, 7.4, 371, 470, 0, 205, 34], b: [512, 9, 367, 462, 0, 192, 21] }
  ], S0.at(-1));

  world.sync(-6, 131, S(8) + 7);
  const voice = narration('narration.mp3', SPEECH), sea = seaSound(world);
  const player = createPlayer({
    root, chapters, unlock() { sea.unlock(); voice.unlock(); }, onSeek: t => world.jump(t), toggles: [{ id: 'snd', label: 'Sound', on: true }, { id: 'flow', label: 'Currents', on: true }],
    onFrame(t, dt, wall, s) {
      const i = chAt(t), u = (t - S0[i]) / chapters[i].d, p = pos(t), c = cam(t);
      const cd = Math.hypot(c.p[0] - p[0], c.p[1], c.p[2] - p[1]);
      const hit = i === 8 ? [7, 17].reduce((a, h) => { const q = t - S0[8] - h; return a + (q < -.15 ? 0 : q < .1 ? (q + .15) * 4 : Math.exp(-(q - .1) / .9)); }, 0) : 0, shake = calm || cd > 40 ? 0 : hit * .008 * Math.sin(t * 31);
      world.begin(world.clock(dt, t, s), wall); world.view(c.p, c.l, c.f, shake, i > 0 && i < 11 && cd < 32 ? [p[0], world.height(...p) + .7, p[1]] : null);
      const big = clamp(cd / 45, 1, 5);
      const onSand = i === 0 || i === 12 || i === 11, rate = [0, 5, 4.5, 1.5, 7, 7, 7, 3, 3, 5, 7.5, 0, 0][i];
      const wade = i === 10 ? smooth(.8, .92, u) : 0;
      me.set({ x: onSand ? p[0] + (i === 11 ? 0 : 6) : p[0], z: onSand ? (i === 11 ? 331 : 348) : p[1], y: onSand ? ground(p[0], i === 11 ? 331 : 348) : wade > .5 ? ground(...p) + .1 : null, yaw: onSand ? 0 : yawT(t), pose: onSand || wade > .5 ? 'stand' : i === 3 ? ['prone', 'sit', smooth(0, .2, u) * smooth(1, .85, u)] : 'prone', phase: t * rate, scale: big, board: !(onSand || wade > .5), visible: true });

      const D = i === 12 ? 2.1 * Math.min(10, t - S0[12]) : drift(t), k = 1; let tagged = null;
      CR.forEach((q, n) => { let x = q.x - D * k; while (x < 100) x += 700; const fade = smooth(100, 122, x) * smooth(800, 770, x), d = Math.hypot(c.p[0] - x, c.p[1], c.p[2] - q.z); pack.place(n, x, q.z, q.y, Math.max(.001, fade * clamp(d / 60, 1, 4.5))); if (n === PICK) tagged = [x, q.z, fade]; }); pack.done();

      const showFlow = s.on('flow') ? (i === 0 || i === 1 ? 0 : i === 2 ? smooth(.32, .45, u) : i === 5 || i === 3 || i === 4 || i === 6 ? .75 : i === 12 ? smooth(.45, .6, u) * .7 : 1) : 0;
      flow.userData.update(wall, showFlow);
      const pts = full.filter(q => q.t <= t).map(q => q.p); if (i > 0 && i < 11) pts.push(p); trail.set(i === 12 ? [] : pts, i < 1 ? 0 : smooth(9, 24, cd));
      const fo = i === 11 ? smooth(.12, .35, u) : 0; fr1.set(F1, fo); fr2.set(F2, fo);

      const dd = near(...p), show = i >= 3 && i <= 6; let q = null;
      if (show) { let best = 1e9; for (const [a, b, e, f] of [[-64, 64, 132, 194], [-56, 56, 190, 204], [-25, 25, 190, 355]]) { const qx = clamp(p[0], a, b), qz = clamp(p[1], e, f), d = Math.hypot(p[0] - qx, p[1] - qz); if (d < best) { best = d; q = [qx, qz]; } } }
      link.set(show ? [p, q] : [], .9, .6);
      if (show) world.label('dist', (p[0] + q[0]) / 2, world.height(...p) + 1.4, (p[1] + q[1]) / 2, Math.round(dd) + ' m', 'big', '', 0, -14);
      if (cd > 26 && i > 0 && i < 12) world.label('me', p[0], world.height(...p) + big * .9, p[1], i === 11 ? 'Me' : 'Me', 'tag', '--c:#ffb51f', 0, -16);
      if (i === 0 && root.classList.contains('started')) world.label('pack', 445, 3, 186, 'About forty people, 150 m out', 'soft', '', 0, -26);
      if (i === 2 && u < .36) world.label('gap', p[0] - 4, 2.6, p[1] - 12, 'The pack is 15 m further out', 'soft', '', 0, -22);
      if (i === 2 && u > .4 || i >= 7 && i <= 9 && cd > 26 || i === 11) { world.label('hn', 0, 7, 176, 'North headland', 'soft'); }
      if (i === 11) { world.label('hs', 1000, 7, 176, 'South headland', 'soft'); if (fo > .5) { world.label('f1', F1[90][0] + 80, 2, F1[90][1] - 46, 'Friend 1', '', 'color:#ffe9b8'); world.label('f2', F2[168][0] - 40, 2, F2[168][1] - 40, 'Friend 2', '', 'color:#bff0e6'); } world.label('in', 500, 2, 331, 'In here', 'tag', '--c:#fff', 0, 22); world.label('out', -305, 2, 331, 'Out here', 'tag', '--c:#fff', 0, 26); }
      if (i === 9) world.label('drain', -92, 1, 186, 'Draining seaward', '', 'color:#ffc4a8', 0, -20);
      if (i === 7) world.label('rip', 92, 1, 158, 'Rip, about 1.5 m/s', '', 'color:#ffc4a8', 0, 26);
      if (i === 12 && tagged[2] > .5) { const x0 = CR[PICK].x, sec = Math.min(30, Math.round((t - S0[12]) * 3)); mark.set([[x0, tagged[1]], [(x0 + tagged[0]) / 2, tagged[1]], [tagged[0], tagged[1]]], 1, 1.4); world.label('tag', tagged[0], 5, tagged[1], 'This one', 'tag', '--c:#ffb51f', 0, -14); world.label('sec', x0, 1.5, tagged[1], sec < 30 ? sec + ' seconds' : '30 seconds, 20 m', 'soft', '', 40, 24); } else mark.set([]);
      voice.frame(t, s, s.on('snd')); sea.frame(t, wall, s, s.on('snd'), { blocks: Math.hypot(near(c.p[0], c.p[2]), c.p[1]), strokes: i > 0 && i < 11 && i !== 3 && !(wade > .5) && cd < 40 ? t * rate / Math.PI : 0, talk: voice.speaking(t), slam: hit });
      world.end(i === 0 || i === 12 ? [490, 355] : p);
    }
  });
  window.__p = player;
}
try { start(); } catch (e) { console.error(e); root.classList.add('failed'); }
