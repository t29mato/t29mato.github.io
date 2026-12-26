import { THREE, World, Surfer, boardGeometry, track, camera, clamp, lerp, smooth, rng, range, segDist } from '../lib/sea.js';
import { createPlayer } from '../lib/player.js';
import { narration, seaSound } from '../lib/sound.js';
const SPEECH = [[0.5,9.3],[10.3,17.9],[19.0,26.8],[27.8,35.1],[37.8,44.5],[45.8,53.3],[54.8,58.9],[61.8,73.2],[74.8,81.6],[86.8,92.1],[93.8,100.8],[102.8,110.5],[111.8,118.5],[120.8,129.9],[132.8,139.9],[141.8,149.9],[153.8,160.0],[161.8,167.9]];

const root = document.getElementById('player');
const chapters = [
  { d: 9.8, clock: '8 August, about 10:00', title: 'The south breakwater', text: 'Ōarai Sun Beach, Ibaraki. The water beside the breakwater is deeper than it looks from the sand, and the current runs seaward along it.' },
  { d: 8.7, clock: 'About 10:00', title: 'No gaps between the sets', text: 'The forecast was 1.3 m at 10.3 seconds. In the water it felt like 1.5 to 2 m, and the sets kept coming. That shaped every decision that followed.' },
  { d: 8.8, clock: 'Before', title: 'Five surfers, all friends', text: 'Beginner A and Intermediate B are out on rental boards. Nobody is watching anybody.' },
  { d: 10, clock: 'About 5 minutes', title: 'Beginner A loses his depth', text: 'He cannot swim. He shouts for help for roughly five minutes and nobody notices. From a distance he is just a person beside a board.' },
  { d: 8, clock: 'Carried out', title: 'The current takes him along the rocks', text: 'He cannot reach the breakwater on his own. The water beside it carries him past the blocks, away from the beach.' },
  { d: 9, clock: 'The first judgement', title: 'Intermediate B gets there first', text: '“If we can get up onto the breakwater, we’re saved.” B is not a beginner, and it is still the wrong call.' },
  { d: 7, clock: 'At the blocks', title: 'The waves break hardest here', text: 'They try to climb out. Set after set lands straight on the rocks.' },
  { d: 13, clock: 'At the blocks', title: 'A is wedged between two tetrapods', text: 'A wave drives him into the gap and the next ones slam him against the concrete. The loose boards are thrown at the blocks until both are wrecked.' },
  { d: 12, clock: 'The second judgement', title: 'Intermediate C climbs onto the blocks', text: 'C is not the most experienced person out there. C braces against the sets and hauls A out of the gap.' },
  { d: 7, clock: 'Clear of the blocks', title: 'Out, but only by a few metres', text: 'C gets both of them to 4. One more set would put them back on the rocks.' },
  { d: 9, clock: 'The alarm', title: 'Surfer D raises the alarm', text: 'D shouts and points at 4. Twenty metres away, Experienced E has just ridden a wave in, and sees it.' },
  { d: 9, clock: 'The approach', title: 'E goes out and around', text: 'Not straight across. Paddling out and coming back from seaward is faster than fighting the sets broadside.' },
  { d: 9, clock: 'The third judgement', title: '“You’re OK, you’re OK.”', text: 'A and B are hanging off a single board, A exhausted. E decides this is not a rescue yet. It is a pause, in the wrong place.' },
  { d: 12, clock: 'About 5 minutes', title: 'Thirty metres straight into the swell', text: 'A lies on E’s board, holding his leash, and E tows him. B and C paddle themselves alongside. It felt like ten minutes.' },
  { d: 9, clock: '10 to 15 minutes', title: 'Waiting for a lull that never comes', text: 'The pull toward the rocks is gone. “We’re all right now.” But the sets toward the beach do not ease.' },
  { d: 12, clock: 'The fourth judgement', title: 'So they use the waves', text: '“When a big one comes, hold your breath, and do not let go of the board.” Three or four big ones carry them in.' },
  { d: 8, clock: 'Standing depth', title: 'Nobody drowned', text: 'Beginner A has cuts from the tetrapods. Both rental boards are destroyed, ¥40,000 each.' },
  { d: 12, clock: 'The whole path', title: 'Away from the structure first', text: 'Out of depth, onto the blocks, clear of them, thirty metres offshore, and only then the beach.' }
];
const S0 = []; { let a = 0; for (const c of chapters) { S0.push(a); a += c.d; } S0.push(a); } const S = i => S0[i];

/* ---------- coast: +X south, -Z seaward (east) ---------- */
const R = [0, 0], B = [18, -98], TIP = [48, -172];
const SH = [[-900, -330], [-420, -130], [-300, -66], [-150, -40], [-75, -32], [0, -36], [14, -50], [24, -50], [46, -28], [77, -14], [130, 5], [300, 22], [1200, 60]];
const shore = x => { for (let i = 1; i < SH.length; i++) if (x <= SH[i][0]) { const a = SH[i - 1], b = SH[i], u = clamp((x - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], u * u * (3 - 2 * u)); } return 60; };
const axis = (x, z) => Math.min(segDist(x, z, R, B), segDist(x, z, B, TIP));
const TAB = [[-60, -3.6], [-28, -2.6], [-10, -1.1], [0, 0], [8, .55], [18, 1.05], [32, 1.75], [44, 1.95], [58, 2.7], [80, 3.6], [120, 5.4], [220, 8.6], [420, 12], [2000, 18]];
const tab = s => { if (s <= -60) return -3.6; for (let i = 1; i < TAB.length; i++) if (s <= TAB[i][0]) { const a = TAB[i - 1], b = TAB[i]; return lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0])); } return 18; };
const bed = (x, z) => { const s = shore(x) - z, d = tab(s); return d + (s > 12 ? 1.1 * smooth(26, 12, axis(x, z)) * smooth(12, 40, s) : 0); };
const depth = (x, z) => { const d = bed(x, z); return Math.max(d * lerp(.42, 1, smooth(8, 17, axis(x, z))), Math.min(d, 1.2)); };
const mound = (x, z) => 3.5 - Math.max(0, axis(x, z) - 3) * .75;
const ground = (x, z) => { let y = -bed(x, z); if (z > 18) y = Math.max(y, lerp(y, 5 + Math.sin(x * .06), smooth(18, 34, z))); if (z > 60) y = 5; return Math.max(y, mound(x, z)); };

const P = { 1: [-62, -84], 2: [-10, -72], 3: [10.4, -100], 4: [5, -107], 5: [-42, -88], 6: [-13, -131], 7: [-48, -48] };
const COL = { A: '#e2432b', B: '#f2a51d', C: '#35a467', D: '#8b9daa', E: '#3b86dc' }, NAME = { A: 'Beginner A', B: 'Intermediate B', C: 'Intermediate C', D: 'Surfer D', E: 'Experienced E' };

function start() {
  const world = new World({
    canvas: root.querySelector('canvas.view'), labels: root.querySelector('.labels'),
    look: { sun: [.5, .72, -.55], zenith: '#2f79ad', horizon: '#b9d3dd', sunColor: '#fff1d6', sunPower: 3, hemi: 2, fill: 1.5, fog: .00055, deep: '#1a4f5c', shallow: '#6f9685', glow: '#3b7a6c', cloud: .32, exposure: .92 },
    bounds: { x0: -330, x1: 330, z0: -420, z1: 40 }, cell: 2, depth, solid: (x, z) => axis(x, z) < 6 ? 1 : 0,
    churn: (x, z) => z < shore(x) + 4 ? smooth(17, 8, axis(x, z)) : 0, period: 10.3, H0: 1.55, sx: -.36,
    xs: [...range(-3000, -360, 130), ...range(-330, -84, 5), ...range(-80, 74, 1.5), ...range(80, 330, 5), ...range(400, 3000, 130)],
    zs: [...range(-4000, -460, 130), ...range(-420, -184, 7), ...range(-180, -28, 1), ...range(-26, 40, 1.6), 70]
  });
  world.land([...range(-1500, -340, 80), ...range(-330, -30, 5), ...range(-28, 62, 1.2), ...range(66, 330, 6), ...range(400, 1500, 80)], [...range(-330, -190, 10), ...range(-184, 20, 1.6), ...range(24, 80, 5), ...range(100, 900, 60)], ground, (c, x, y, z) => {
    const a = axis(x, z); if (a < 9 && mound(x, z) > -bed(x, z) + .05) return c.set(a < 2.6 ? '#cfcabb' : '#3a3833');
    if (z < 20) return c.set('#dccfae'); if (z < 34) return c.set('#b9ab7c').lerp(new THREE.Color('#8a925d'), .4 + .3 * Math.sin(x * .3 + z)); if (z < 74) return c.set('#59694a'); if (z < 84) return c.set('#8d8d8b'); return c.set('#8f9a70');
  });
  const r = rng(8), pines = []; for (let x = -420; x < 520; x += 5.5) for (let k = 0; k < 4; k++) { if (x < -20 && x > -75 && k < 3) continue; const z = 38 + k * 9 + r() * 7; pines.push({ x: x + r() * 5, y: ground(x, z) - .2, z, s: .8 + r() * .6 }); } world.pines(pines);

  /* ---------- armour ---------- */
  const wedge = P[3], blocks = [], tint = ['#a9a59a', '#928e84', '#b7b3a8', '#7e7a71'];
  const lay = (a, b, from, cap) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L; for (let s = from; s < L; s += 1.5) for (const side of [-1, 1]) for (let o = 3.2; o < 9.6; o += 1.45) { const x = a[0] + ux * s - uz * o * side + (r() - .5), z = a[1] + uz * s + ux * o * side + (r() - .5); if (Math.hypot(x - wedge[0], z - wedge[1]) < 1.75) continue; blocks.push({ x, z, y: Math.max(-1.3, 3.1 - (o - 3) * .68) + r() * .5, s: .95 + r() * .2, rx: r() * 6, ry: r() * 6, rz: r() * 6, c: tint[Math.floor(r() * 4)] }); } };
  lay(R, B, 30); lay(B, TIP, 0); for (let a = 0; a < 6.3; a += .21) for (let o = 1; o < 9.4; o += 1.8) { const x = TIP[0] + Math.cos(a) * o, z = TIP[1] + Math.sin(a) * o; if (x * .375 - z * .927 > 176) blocks.push({ x, z, y: 2.9 - o * .42 + r() * .5, s: 1.05, rx: r() * 6, ry: r() * 6, rz: r() * 6, c: tint[Math.floor(r() * 4)] }); }
  blocks.push({ x: wedge[0] + .4, y: -.15, z: wedge[1] - 1.65, s: 1.25, ry: .4, rz: .25, c: '#a9a59a' }, { x: wedge[0] + .7, y: -.1, z: wedge[1] + 1.65, s: 1.25, ry: 2.6, rz: -.2, c: '#b7b3a8' });
  world.tetrapods(blocks);
  const sp = []; const run = (a, b, from) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); for (let s = from; s <= L; s += 4.5) for (const q of [-1, 1]) sp.push([a[0] + dx / L * s - dz / L * 8.6 * q, a[1] + dz / L * s + dx / L * 8.6 * q, -dz / L * -q * .5, dx / L * -q * .5]); }; run(R, B, 48); run(B, TIP, 4); sp.push([TIP[0] + 3, TIP[1] - 8, 0, 0]);
  world.spray(sp, 80, 1.1);
  const flow = world.currents([
    { pts: [[-4, -56], [0, -74], [5, -92], [9, -112], [18, -134], [30, -160], [42, -184]], v: 9, gap: 9, c: '#ffd0c2', s: .8, w: 4 }, { pts: [[-14, -58], [-10, -78], [-4, -98], [2, -118], [12, -142]], v: 8, gap: 10, c: '#ffd0c2', s: .8, w: 4 }
  ]);

  /* ---------- people ---------- */
  const F = {}; for (const k in COL) F[k] = new Surfer(world, { trim: COL[k], suit: '#1b252a', board: k === 'E' ? '#eaf4ff' : k === 'C' ? '#f2fbef' : '#fdf6e4' });
  const bg = boardGeometry(), half = boardGeometry(1.05, .54), bm = c => new THREE.MeshStandardMaterial({ color: c, roughness: .4 }), mk = (g, c) => { const m = new THREE.Mesh(g, bm(c)); m.castShadow = true; world.scene.add(m); return m; };
  const loose = { A: [mk(bg, '#ffe9df'), mk(half, '#ffe9df'), mk(half, '#ffe9df')], B: [mk(bg, '#fff0c9'), mk(half, '#fff0c9'), mk(half, '#fff0c9')] };
  const put = (m, x, z, yaw, rx = 0, rz = 0, y = null, s = 1) => { m.visible = true; m.position.set(x, (y ?? world.height(x, z)) + .05, z); m.rotation.set(rx, yaw, rz, 'YXZ'); m.scale.setScalar(s); };
  // Paths [t, x, z]
  const tr = k => track(k.map(q => [q[0], ...(q.length === 2 ? P[q[1]] : [q[1], q[2]])]));
  const hit = S(7) + 3;                       // the crest that wedges A
  const path = {
    A: tr([[0, -20, -56], [S(2), -19, -58], [S(3), -14, -66], [S(3) + 3, 2], [S(4), -8, -75], [S(5), 5, -109], [S(5) + 4, 6.5, -113], [S(6), 7, -111], [S(6) + 5, 7.6, -103], [S(7), 7.4, -101.4], [hit - .3, 7.2, -101], [hit + .7, 3], [S(8) + 6.6, 3], [S(8) + 9, 9, -102.6], [S(9), 7.6, -103.6], [S(9) + 4, 4], [S(13) + 1, 4], [S(14), 6], [S(15) + 1, 6], [S(15) + 4.2, -25, -103], [S(15) + 5.6, -27, -98], [S(15) + 8.2, -39, -70], [S(16), 7], [S(17), -46, -45]]),
    B: tr([[0, -30, -60], [S(4) + 2, -30, -64], [S(5), -6, -98], [S(5) + 3, 3.6, -110.6], [S(6), 4.6, -109.6], [S(6) + 5, 5.8, -104.8], [S(7) + 13, 4.6, -104.6], [S(8) + 8, 4, -106], [S(9) + 4, 3.8, -108.4], [S(13) + 1, 3.8, -108.4]]),
    C: tr([[0, -40, -70], [S(5), -40, -76], [S(7) + 6, -18, -94], [S(8), 0, -100], [S(8) + 2, 7.2, -99], [S(8) + 3.6, 12.4, -99.5], [S(8) + 8, 12.2, -99.6], [S(9), 8.6, -101.5], [S(9) + 4, 6.6, -105], [S(13), 6.6, -105]]),
    D: tr([[0, 5], [S(12), 5], [S(13), -112, -96], [S(17), -112, -96]]), // D only raised the alarm: well clear of the run in
    E: tr([[0, 1], [S(10) - 6, 1], [S(10), -60, -74], [S(10) + 3.2, -57, -60], [S(10) + 5, -56, -61], [S(11), -56, -64], [S(11) + 4, -36, -112], [S(11) + 7, -10, -121], [S(12), 1.5, -110.5], [S(13), 1.5, -110.5]])
  };
  const yawOf = (f, t) => { const a = f(t - .35), b = f(t + .35), dx = b[0] - a[0], dz = b[1] - a[1]; return Math.hypot(dx, dz) < .03 ? null : Math.atan2(-dx, -dz); };
  const tow = t => path.A(t), towYaw = track([[S(13), .85], [S(14), .75], [S(14) + 2, .3], [S(15), .3], [S(15) + 2, 2.8], [S(16), 2.75]]);
  let sc = () => 1; // how much a figure is enlarged for the current camera
  // B and C paddle themselves: B off the tow's left side, C off its right and a little behind; [across, back] in metres, opening out from 4
  const OFF = { B: [-3.4, .4], C: [3.6, 2.2] }, beside = (t, k) => { const q = path.A(t), y = +towYaw(t), g = sc(...q), o = smooth(S(13) + .6, S(13) + 3.5, t), [a, b] = OFF[k], w = lerp(.55, 1, o) * g; return [q[0] + (Math.cos(y) * a + Math.sin(y) * b) * w, q[1] + (-Math.sin(y) * a + Math.cos(y) * b) * w]; };
  const resting = t => t > S(14) + 1.2 && t < S(15);
  const last = {}; const face = (k, t, d) => { const y = yawOf(path[k], t); if (y !== null) last[k] = y; return y ?? last[k] ?? d; };

  const chain = world.ribbon('#ffffff', 5), tail = world.ribbon('#ff6a4a', 3.5), eTrail = world.ribbon('#8cc4ff', 3.5), leash = world.ribbon('#10181b', 2.5), point = world.ribbon('#ffffff', 2, 2.2);
  const chainPts = []; [2, 3, 4, 6, 7].forEach((k, i, a) => { if (!i) return; const p = P[a[i - 1]], q = P[k]; for (let s = i === 1 ? 0 : 1; s <= 24; s++) chainPts.push([lerp(p[0], q[0], s / 24), lerp(p[1], q[1], s / 24)]); });

  const cam = camera([
    { t: 0, a: [-150, 64, 34, -10, 0, -84, 42], b: [-118, 46, 6, 0, 0, -88, 42] },
    { t: S(1), a: [-34, 2.6, -46, 12, 1, -96, 44], b: [-30, 2.4, -52, 14, 1, -100, 40] },
    { t: S(2), a: [-74, 40, -14, -27, 0, -74, 44], b: [-64, 33, -22, -26, 0, -72, 44] },
    { t: S(3), on: path.A, a: [-5, 2.2, 4, .5, .4, -1.2, 44], b: [-5.6, 1.7, 1.6, 1, .5, -.8, 40] },
    { t: S(3) + 5.5, a: [-52, 5.6, -40, -16, 0, -70, 36], b: [-52, 5.4, -42, -14, 0, -71, 32] },
    { t: S(4), a: [-50, 34, -60, 4, 0, -92, 44], b: [-44, 30, -76, 8, 0, -101, 44] },
    { t: S(5), on: path.A, a: [-10, 3.4, -6, 1, .3, 1, 44], b: [-6.5, 2.3, -5.5, 1.5, .6, 2, 42] },
    { t: S(6), a: [-7, 4.4, -112, 10, .8, -101, 42], b: [-3.5, 3, -108.5, 10, .8, -101, 42] },
    { t: S(7), a: [2.4, 2.7, -105.4, 10.4, .5, -100, 44], b: [4.6, 2.2, -103.4, 10.5, .6, -100.1, 40] },
    { t: S(8), a: [-3, 4.6, -109, 10, 1, -100, 42], b: [4.4, 3.2, -104.2, 11.2, 1.1, -99.8, 42] },
    { t: S(9), a: [-16, 9, -96, 9, 0, -105, 40], b: [-18, 13, -98, 10, 0, -106, 40] },
    { t: S(10), a: [-66, 5, -50, -46, .8, -84, 42], b: [-68, 6, -52, -40, .8, -88, 40] },
    { t: S(11), a: [-104, 44, -46, -32, 0, -90, 42], b: [-84, 42, -66, -22, 0, -102, 42] },
    { t: S(12), a: [-6, 3.2, -114, 4.8, .3, -107.4, 42], b: [-3, 2.4, -113, 5.4, .4, -106.6, 40] },
    { t: S(13), on: t => tow(t), a: [-7, 3, 5, -1, .4, -1, 44], b: [-9, 4, 6, -1, .2, -1.6, 44] },
    { t: S(13) + 6, a: [-52, 30, -104, 0, 0, -116, 42], b: [-56, 34, -110, 0, 0, -119, 42] },
    { t: S(14), on: tow, a: [-9, 3, 8, 1, .4, -2, 42], b: [-6, 2.6, 9.5, 1.5, .4, -2, 42] },
    { t: S(15), on: tow, a: [5, 2.6, -8, -1, .5, 1, 42], b: [6, 3, 7.5, -1, .4, -.5, 46] },
    { t: S(15) + 7, on: tow, a: [-3, 3.4, 13, 0, .4, -3, 42], b: [-3, 3, 11, 0, .4, -2, 42] },
    { t: S(16), a: [-55, 3, -33, -45, .7, -48, 40], b: [-58, 4, -34, -44, .7, -50, 40] },
    { t: S(17), a: [-116, 66, -30, -16, 0, -78, 42], b: [-108, 88, -34, -18, 0, -76, 42] }
  ], S0.at(-1));

  world.sync(9, -101, hit);
  const voice = narration('narration.mp3', SPEECH), sea = seaSound(world);
  const player = createPlayer({
    root, chapters, unlock() { sea.unlock(); voice.unlock(); }, toggles: [{ id: 'snd', label: 'Sound', on: true }, { id: 'flow', label: 'Current', on: true }], onSeek: t => world.jump(t),
    onFrame(t, dt, wall, s) {
      let i = chapters.length - 1; while (i && t < S(i)) i--; const u = (t - S(i)) / chapters[i].d, c = cam(t);
      world.begin(world.clock(dt, t, s), wall); world.view(c.p, c.l, c.f, 0, Math.hypot(c.p[0] - c.l[0], c.p[2] - c.l[2]) < 24 ? [c.l[0], Math.max(c.l[1], world.height(c.l[0], c.l[2]) + .6), c.l[2]] : null);
      sc = (x, z) => clamp(Math.hypot(c.p[0] - x, c.p[1], c.p[2] - z) / 38, 1, 3); const on = [], kl = sc(...P[7]), name = (k, x, z, y = 1.2) => on.push([k, x, z, y]);
      const towing = t >= S(13) + 1, last16 = i >= 16, stand = last16 ? 1 : smooth(S(16) - 1.2, S(16) - .2, t);

      // A
      { const [x, z] = path.A(t), k = sc(x, z);
        if (towing && !last16) { const yaw = towYaw(t); F.A.set({ x, z, yaw, pose: 'lieBack', board: false, scale: k }); name('A', x, z); }
        else if (last16) F.A.set({ x: P[7][0], z: P[7][1], y: -bed(...P[7]) + .35, yaw: 3, pose: 'wade', phase: wall * .6, board: false, scale: kl }), name('A', ...P[7], 1.7);
        else if (t > hit && t < S(8) + 6.6) { const sl = Math.exp(-Math.pow((world.waveAt(x, z).tau) / .7, 2)); F.A.set({ x: x + sl * .28, z: z + sl * .1, y: .12 + sl * .22, yaw: 1.3, pose: 'wedged', phase: wall * 1.5, board: false, roll: sl * .35, scale: 1 }); name('A', x, z, 1.4); }
        else { const early = t < S(3); F.A.set({ x, z, yaw: early ? .5 : lerp(.5, .1, smooth(S(3), S(4), t)), pose: early ? 'sit' : t < S(3) + 1.5 ? ['sit', 'help', smooth(S(3), S(3) + 1.5, t)] : t < S(5) + 3 ? 'help' : 'hang', phase: wall * 4, board: t < S(6), scale: k }); name('A', x, z); } }
      // B
      { let [x, z] = path.B(t); const k = sc(x, z);
        if (towing && !last16) { const q = beside(t, 'B'), k = sc(...q); F.B.set({ x: q[0], z: q[1], yaw: +towYaw(t) + .05 * Math.sin(wall * .5), pose: resting(t) ? 'sit' : 'prone', phase: wall * 5.2 + 1, scale: k }); name('B', ...q); }
        else if (last16) F.B.set({ x: P[7][0] + 1.5, z: P[7][1] + .5, y: -bed(P[7][0] + 1.5, P[7][1]) + .35, yaw: 2.7, pose: 'wade', phase: wall * .6 + 1, board: false, scale: kl }), name('B', P[7][0] + 1.5, P[7][1] + .5, 1.7);
        else { const mv = t > S(4) + 2 && t < S(5) + 3, off = t > S(6); F.B.set({ x, z, yaw: mv ? face('B', t, .6) : t < S(4) + 2 ? .4 : .2, pose: mv ? 'prone' : t < S(4) + 2 ? 'sit' : 'hangL', phase: wall * 6, board: !off, scale: k }); name('B', x, z); } }
      // the single board A and B hang off at 4 is C's
      { const [x, z] = path.C(t), k = sc(x, z);
        if (last16) F.C.set({ x: P[7][0] + 3.2, z: P[7][1] - .6, y: -bed(P[7][0] + 3.2, P[7][1] - .6) + .35, yaw: 2.9, pose: 'wade', phase: wall * .6 + 2, board: false, scale: kl }), name('C', P[7][0] + 3.2, P[7][1] - .6, 1.7);
        else if (towing) { const q = beside(t, 'C'), k = sc(...q); F.C.set({ x: q[0], z: q[1], yaw: +towYaw(t) + .05 * Math.sin(wall * .43 + 2), pose: resting(t) ? 'sit' : 'prone', phase: wall * 5.7, scale: k }); name('C', ...q); }
        else if (t > S(8) + 2 && t < S(9) - .4) { const up = smooth(S(8) + 2, S(8) + 3.4, t) * smooth(S(9), S(9) - 2.6, t); F.C.set({ x, z, y: lerp(world.height(x, z), 1.55, up), yaw: 1.25 + .5 * smooth(S(8) + 3, S(8) + 4, t), pose: 'brace', board: false, scale: 1 }); name('C', x, z, 3); }
        else { const mv = t > S(5) && t < S(8) + 2; F.C.set({ x, z, yaw: mv ? face('C', t, -.6) : .3, pose: mv ? 'prone' : t < S(5) ? 'sit' : 'hang', phase: wall * 6, board: t < S(8) + 2, scale: k }); name('C', x, z); } }
      // D
      { const [x, z] = path.D(t), k = sc(x, z), al = i === 10 || i === 11; F.D.set({ x, z, yaw: al ? -1.15 : .3, pose: al ? 'point' : 'sit', phase: wall * 2, scale: k }); name('D', x, z); }
      // E
      { let [x, z] = path.E(t); const k = sc(x, z);
        if (last16) F.E.set({ x: P[7][0] - 1.8, z: P[7][1] - .4, y: -bed(P[7][0] - 1.8, P[7][1] - .4) + .35, yaw: 3.3, pose: 'wade', phase: wall * .6 + 3, board: false, scale: kl }), name('E', P[7][0] - 1.8, P[7][1] - .4, 1.7);
        else if (towing) { const q = path.A(t), y = towYaw(t), ah = i >= 15 ? -.2 : 2.9, sd = i >= 15 ? 1 : 0, ex = q[0] - Math.sin(y) * ah + Math.cos(y) * .0, ez = q[1] - Math.cos(y) * ah; F.E.set({ x: i >= 15 ? q[0] : ex, z: i >= 15 ? q[1] : ez, yaw: y, pose: i >= 15 ? 'hang' : 'prone', phase: wall * (i === 13 ? 6 : 2), board: false, scale: k }); name('E', i >= 15 ? q[0] + Math.cos(y) * .5 * k : ex, i >= 15 ? q[1] - Math.sin(y) * .5 * k : ez, i >= 15 ? .5 : 1.2); leash.set(i < 15 ? [[ex + Math.sin(y) * 1.2, ez + Math.cos(y) * 1.2], [q[0] - Math.sin(y) * .9, q[1] - Math.cos(y) * .9]] : [], 1, .25); }
        else { const mv = t > S(10) - 6 && t < S(12), rd = t > S(10) - 1 && t < S(10) + 2.6; F.E.set({ x, z, yaw: rd ? 3.0 : mv ? face('E', t, 0) : i >= 12 ? -1.2 : .2, pose: rd ? 'brace' : mv ? 'prone' : 'sit', phase: wall * 7, scale: k }); name('E', x, z, rd ? 1.7 : 1.2); }
        if (!towing || last16) leash.set([]); }

      // boards adrift
      for (const k of ['A', 'B']) for (const m of loose[k]) m.visible = false;
      if (t >= S(6) && t < S(10)) [['A', 9, -103.4, 0], ['B', 7.6, -98.2, 2.1]].forEach(([k, x, z, o]) => { const w = world.waveAt(x, z), hitK = Math.exp(-Math.pow((w.tau - .3) / .8, 2)), broke = t > hit + (k === 'A' ? 1 : 4.5), sx = x + hitK * 1.7 - .5 * Math.sin(wall * .7 + o), sz = z + .5 * Math.sin(wall * .5 + o); if (!broke) put(loose[k][0], sx, sz, .9 + o + .3 * Math.sin(wall * .6), .15 * Math.sin(wall) - hitK * .7, hitK * .6); else { put(loose[k][1], sx, sz, .7 + o + .4 * Math.sin(wall * .5), hitK * .9, .15 * Math.sin(wall * 1.3)); put(loose[k][2], sx - 1.5 - Math.sin(wall * .3), sz + 1, 2.2 + o, .1, -hitK * .8); } });
      // C's board at 4, then E's board under the tow
      if (t >= S(9) - 1 && !towing) { const q = path.A(t); put(loose.A[0], q[0] - .35, q[1] + .1, .15, 0, 0, null, sc(...q)); }
      if (towing) { const q = last16 ? [P[7][0] - 3, P[7][1]] : path.A(t), y = last16 ? 1.2 : towYaw(t), e = 1.1; const pi = Math.atan2(world.height(q[0] - Math.sin(y) * e, q[1] - Math.cos(y) * e) - world.height(q[0] + Math.sin(y) * e, q[1] + Math.cos(y) * e), 2 * e) * .85; put(loose.B[0], q[0], q[1], y, pi, 0, null, sc(...q)); }

      /* ---------- annotation ---------- */
      const started = root.classList.contains('started'), far = Math.hypot(c.p[0] - c.l[0], c.p[1], c.p[2] - c.l[2]) > 26;
      const over = i === 0 || i === 17; if (started && !over) for (const [k, x, z, y] of on) { if (i === 1 || k === 'D' && i > 11) continue; const g = sc(x, z); world.label('w' + k, x, Math.max(0, world.height(x, z)) + y * g, z, NAME[k], 'tag', `--c:${COL[k]};--k:${k === 'B' || k === 'D' ? '#10181b' : '#fff'}`, 0, -14); }
      const num = (n, off) => world.label('p' + n, P[n][0], 1, P[n][1], String(n), 'pos' + (off ? ' off' : ''));
      if (i === 17) { [2, 3, 4, 6, 7].forEach((n, k) => { if (u > k * .13) num(n); }); const say = { 2: 'out of depth', 3: 'the blocks', 4: 'not safe', 6: 'holding point', 7: 'standing depth' }; [2, 3, 4, 6, 7].forEach((n, k) => { if (u > k * .13) world.label('s' + n, P[n][0], 1, P[n][1], say[n], '', '', n === 3 ? 52 : n === 4 ? -14 : 0, n === 3 ? 0 : n === 4 ? -26 : 27); }); }
      if (i === 3 && c.i >= 4) num(2); if (i === 4) { num(2, true); num(3); } if (i === 9) { num(3, true); num(4); } if (i === 10) num(4); if (i === 11) { num(1, true); num(5, true); num(4); } if (i === 13 && c.i >= 15) { num(4, true); num(6); }
      if (i === 3 && Math.sin(wall * 2.2) > -.5) { const [x, z] = path.A(t); world.label('help', x, 1.4 * sc(x, z), z, 'Help!', 'big', 'color:#ffd9cf', 44, -34); }
      if (i === 0 && started) world.label('bw', 26, 5, -118, 'South breakwater, tetrapods', '', '', 0, -18);
      if (i === 0 && started && u > .35) world.label('cur', 2, .5, -110, 'Current runs seaward', '', 'color:#ffd9cf', -84, 0);
      if (i === 13 && c.i >= 15) world.label('30', -4, 1, -119, '30 m', 'big', '', -34, 0);
      if (i === 7 && t > hit + .8 && u < .75) world.label('gap', P[3][0], .4, P[3][1], 'Wedged', '', '', 0, 44);
      flow.userData.update(wall, s.on('flow') ? (i === 0 ? smooth(.2, .4, u) : i === 4 ? 1 : i === 5 ? .6 : i === 11 ? .6 : i === 9 ? .7 : 0) : 0);
      const seg = (f, a, b) => { const o = []; for (let q = a; q < b; q += .25) o.push(f(q)); if (b > a) o.push(f(b)); return o; };
      tail.set(i === 4 || i === 5 ? seg(path.A, S(3) + 3, t) : i === 13 && c.i >= 15 ? seg(path.A, S(13) + 1, t) : [], far ? 1 : .5);
      eTrail.set(i === 11 ? seg(path.E, S(11), t) : []);
      const dp = path.D(t); point.set(i === 10 && u > .3 ? [dp, P[4]] : [], .8, 1);
      chain.set(i === 17 ? chainPts.slice(0, Math.ceil(chainPts.length * clamp(u / .62))) : []);
      voice.frame(t, s, s.on('snd')); sea.frame(t, wall, s, s.on('snd'), { blocks: Math.hypot(Math.max(0, axis(c.p[0], c.p[2]) - 9), c.p[1]), strokes: !far && (i === 5 || i === 13) ? t * 1.6 : 0, talk: voice.speaking(t) });
      world.end(far ? [c.l[0], c.l[2]] : [c.l[0], c.l[2]]);
    }
  });
  window.__p = player;
}
try { start(); } catch (e) { console.error(e); root.classList.add('failed'); }
