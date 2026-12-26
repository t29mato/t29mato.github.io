// Gojo vs Sukuna: choreography, cameras and sound. Everything on screen is a
// function of story time t, so any frame can be reached from any other.
import * as THREE from '../lib/three.module.min.js';
import { createPlayer } from '../lib/player.js';
import { narration } from '../lib/sound.js';
import { loadCast, Fighter, light, mixPose, clamp, lerp, smooth } from './fighters.js';
import * as FXL from './vfx.js';
import { createCity } from './city.js';
const { min, max, sin, cos, PI, abs, exp, floor, pow, sqrt } = Math;
const root = document.getElementById('player'), view = root.querySelector('canvas.view'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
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
const V = (x, y, z) => new THREE.Vector3(x, y, z), E = { l: u => u, s: u => u * u * (3 - 2 * u), o: u => 1 - pow(1 - u, 3), O: u => 1 - pow(1 - u, 6), i: u => u * u * u, I: u => pow(u, 5), x: u => u < 1 ? 0 : 1, b: u => { const c = 1.9; return 1 + (c + 1) * pow(u - 1, 3) + c * pow(u - 1, 2); } };

/* ---------- poses: body space, +z forward, +x the figure's left ---------- */
const P = {
  pocket: { h: [.02, -.02, 0], hr: [0, .08, .03], ch: [-.05, -.05, -.02], hd: [.04, 0, .04], L: [.235, .93, .07], R: [-.235, .93, .07], le: [.62, 1.12, -.35], re: [-.62, 1.12, -.35], lb: [1, 0, .4], rb: [-1, 0, .4], l: [.15, 0, .05, .3, 0], r: [-.13, 0, -.05, -.2, 0] },
  proud: { h: [-.02, -.02, 0], hr: [0, -.12, -.02], ch: [-.1, .1, 0], hd: [.04, .02, -.06], L: [.36, .92, .04], R: [-.36, .92, .06], le: [.7, 1.2, -.4], re: [-.7, 1.2, -.4], l: [.2, 0, .04, .4, 0], r: [-.18, 0, -.04, -.35, 0] },
  palm: { h: [0, -.02, 0], hd: [0, 0, .05], ch: [-.03, -.12, 0], L: [.235, .93, .07], R: [-.14, 1.36, .5], le: [.62, 1.12, -.35], re: [-.65, 1.05, .05], rh: 'open', rf: [-.05, 1, .12], rb: [0, .05, -1], l: [.15, 0, .05, .3, 0], r: [-.13, 0, -.05, -.2, 0] },
  guard: { h: [0, -.16, 0], hr: [.1, -.5, 0], sp: [.08, 0, 0], ch: [.06, .1, 0], hd: [-.12, .4, 0], L: [.1, 1.38, .42], R: [-.13, 1.28, .26], le: [.55, .95, .1], re: [-.6, .95, -.1], lh: 'fist', rh: 'fist', lb: [.5, .6, .3], rb: [-.6, .6, .3], l: [.12, 0, .34, .1, 0], r: [-.2, 0, -.34, -.7, 0], lk: [.2, .5, 1.4], rk: [-.6, .5, .8] },
  run: { h: [0, -.2, .12], hr: [.5, .1, 0], sp: [.15, 0, 0], ch: [.1, -.35, 0], hd: [-.55, .2, 0], L: [.3, 1.2, .3], R: [-.35, 1.05, -.42], le: [.5, 1, -.3], re: [-.5, 1.3, -.7], lh: 'fist', rh: 'fist', l: [.1, .02, .5, 0, -.1], r: [-.1, .28, -.72, 0, 1.1], lk: [.1, .6, 1.5], rk: [-.1, .3, .5] },
  jab: { h: [0, -.2, .16], hr: [.18, .35, 0], sp: [.12, .2, 0], ch: [.08, .45, 0], hd: [-.15, -.85, 0], L: [.44, 1.1, -.3], R: [-.02, 1.47, .92], le: [.6, .95, -.2], re: [-.6, 1.25, .3], lh: 'fist', rh: 'fist', lb: [.6, .5, 0], rb: [-.1, 1, 0], l: [.16, 0, .46, .1, 0], r: [-.16, .02, -.5, -.5, .45], lk: [.2, .5, 1.6], rk: [-.3, .4, .6] },
  hook: { h: [0, -.2, .12], hr: [.12, -.45, 0], sp: [.1, -.3, 0], ch: [.08, -.55, .1], hd: [-.12, 1, 0], L: [-.06, 1.44, .82], R: [-.2, 1.3, .16], le: [.7, 1.5, .35], re: [-.6, .95, -.1], lh: 'fist', rh: 'fist', lb: [.2, 1, 0], rb: [-.6, .6, .3], l: [.2, 0, .4, -.3, 0], r: [-.18, .02, -.42, -.6, .4], lk: [.2, .5, 1.6], rk: [-.3, .4, .7] },
  upper: { h: [0, -.05, .14], hr: [-.12, .5, 0], sp: [-.15, .2, 0], ch: [-.2, .4, 0], hd: [-.2, -.7, 0], L: [.25, 1.15, .05], R: [-.02, 1.92, .48], le: [.6, .9, -.2], re: [-.35, 1.3, .55], lh: 'fist', rh: 'fist', rb: [0, 0, 1], l: [.16, 0, .34, .1, 0], r: [-.16, .05, -.3, -.4, .7], lk: [.2, .5, 1.5], rk: [-.2, .5, .9] },
  block: { h: [0, -.18, -.06], hr: [.12, 0, 0], sp: [.12, 0, 0], ch: [.12, 0, 0], hd: [.06, 0, 0], L: [-.08, 1.58, .32], R: [.08, 1.52, .36], le: [.45, 1.15, .35], re: [-.45, 1.12, .35], lh: 'fist', rh: 'fist', lb: [0, .2, 1], rb: [0, .2, 1], l: [.2, 0, .24, .25, 0], r: [-.22, 0, -.28, -.5, 0], lk: [.3, .5, 1.4], rk: [-.4, .5, 1] },
  hurt: { h: [0, -.12, -.1], hr: [-.35, .2, .1], sp: [-.25, .1, 0], ch: [-.3, .15, .1], hd: [-.5, .3, .15], L: [.5, 1.35, .3], R: [-.52, 1.2, .25], le: [.6, 1, -.2], re: [-.6, 1, -.2], lh: 'open', rh: 'open', l: [.16, .02, .38, .2, -.4], r: [-.18, 0, -.2, -.4, 0], lk: [.2, .5, 1.4], rk: [-.3, .5, 1] },
  gut: { h: [0, -.14, -.22], hr: [.55, 0, 0], sp: [.3, 0, 0], ch: [.3, 0, 0], hd: [-.35, 0, .1], L: [.42, 1.0, .62], R: [-.42, 1.02, .6], le: [.6, 1.2, 0], re: [-.6, 1.2, 0], lh: 'open', rh: 'open', l: [.14, .06, .34, 0, .35], r: [-.16, .1, .28, 0, .4], lk: [.2, .6, 1.4], rk: [-.2, .6, 1.4] },
  kick: { h: [.06, -.02, -.02], hr: [-.2, 1.05, -.42], sp: [0, .1, -.15], ch: [0, -.15, -.1], hd: [.1, -.85, .35], L: [.42, 1.25, -.1], R: [-.3, 1.3, .3], le: [.6, 1, -.4], re: [-.6, 1, 0], lh: 'fist', rh: 'fist', l: [.08, 0, -.02, .8, 0], r: [-.06, 1.34, .92, 0, .5], lk: [.3, .5, 1], rk: [-.7, 1.4, .3] },
  axe: { h: [0, .1, 0], hr: [-.15, 0, 0], sp: [.3, 0, 0], ch: [.25, 0, 0], hd: [.15, 0, 0], L: [.55, 1.5, -.2], R: [-.55, 1.5, -.2], le: [.6, 1.1, -.4], re: [-.6, 1.1, -.4], lh: 'fist', rh: 'fist', l: [.1, .4, -.35, 0, .9], r: [-.08, .75, .92, 0, .15], lk: [.2, .8, .8], rk: [-.1, 1.3, 1] },
  heel: { h: [0, .12, 0], hr: [-.35, 0, 0], sp: [.05, 0, 0], ch: [.05, 0, 0], hd: [.35, 0, 0], L: [.6, 1.45, -.1], R: [-.6, 1.45, -.1], le: [.6, 1.1, -.4], re: [-.6, 1.1, -.4], lh: 'fist', rh: 'fist', l: [.1, .45, -.3, 0, .8], r: [-.06, 1.95, .5, 0, -.3], lk: [.2, .8, .8], rk: [-.1, 1.5, 1.2] },
  slam: { h: [0, .1, 0], hr: [.3, 0, 0], sp: [.3, 0, 0], ch: [.3, 0, 0], hd: [-.2, 0, 0], L: [.1, 1.05, .72], R: [-.1, 1.05, .72], le: [.6, 1.3, .2], re: [-.6, 1.3, .2], lh: 'fist', rh: 'fist', l: [.12, .5, -.3, 0, .9], r: [-.12, .3, -.1, 0, .7] },
  land: { h: [0, -.48, 0], hr: [.45, 0, 0], sp: [.2, 0, 0], ch: [.1, 0, 0], hd: [-.5, 0, 0], L: [.62, .82, -.3], R: [-.08, .12, .5], le: [.8, 1.1, -.6], re: [-.6, .7, .3], lh: 'open', rh: 'open', rf: [0, -.1, 1], rb: [0, 1, .1], l: [.24, 0, .3, .35, 0], r: [-.24, 0, -.3, -.3, .6], lk: [.7, .5, 1.2], rk: [-.6, .3, 1] },
  down: { h: [0, -.62, -.05], hr: [-.55, 0, 0], sp: [.2, 0, 0], ch: [.2, 0, 0], hd: [.3, 0, 0], L: [.5, .1, -.5], R: [-.5, .1, -.5], le: [.8, .6, -.6], re: [-.8, .6, -.6], lh: 'open', rh: 'open', lf: [.3, 0, -1], rf: [-.3, 0, -1], lb: [0, 1, 0], rb: [0, 1, 0], l: [.2, 0, .55, .2, 0], r: [-.18, 0, .35, -.2, 0], lk: [.3, .9, .6], rk: [-.3, .9, .6] },
  point: { h: [0, -.02, 0], hr: [0, .35, 0], ch: [-.05, .3, 0], hd: [.06, -.6, -.06], L: [.3, .95, -.02], R: [-.06, 1.5, .62], re: [-.7, 1.15, .1], rh: 'sign', rb: [-1, .2, 0], l: [.18, 0, .12, .3, 0], r: [-.18, 0, -.14, -.6, 0] },
  sweep: { h: [0, -.06, .05], hr: [.05, -.35, 0], sp: [0, -.25, 0], ch: [0, -.5, 0], hd: [0, 1, -.05], L: [.32, .95, -.15], R: [.55, 1.18, .42], re: [-.3, .9, .6], rh: 'sign', rb: [0, 0, 1], l: [.2, 0, .24, .1, 0], r: [-.2, 0, -.22, -.6, .15] },
  lean: { h: [.05, -.3, .12], hr: [-.75, .25, .1], sp: [-.4, 0, 0], ch: [-.35, .1, 0], hd: [.5, 0, 0], L: [.62, 1.02, -.3], R: [-.55, .95, -.35], le: [.7, .7, -.6], re: [-.7, .7, -.6], lh: 'open', rh: 'open', l: [.2, 0, .42, .2, 0], r: [-.22, 0, .02, -.4, 0], lk: [.3, .6, 1.4], rk: [-.4, .6, 1.2] },
  flip: { h: [0, .1, 0], hr: [.4, .3, 0], sp: [.4, 0, 0], ch: [.3, 0, 0], hd: [.2, 0, 0], L: [.45, 1.2, .35], R: [-.45, 1.2, .3], le: [.6, .9, 0], re: [-.6, .9, 0], l: [.14, .55, .3, 0, .4], r: [-.14, .35, .05, 0, .7], lk: [.2, 1.2, 1], rk: [-.2, 1, 1] },
  shadow: { h: [0, -.04, 0], ch: [.05, 0, 0], hd: [.08, 0, 0], L: [.05, 1.2, .36], R: [-.05, 1.2, .36], le: [.7, 1.05, .05], re: [-.7, 1.05, .05], lh: 'fist', rh: 'fist', lb: [.3, .3, 1], rb: [-.3, .3, 1], l: [.19, 0, .06, .35, 0], r: [-.19, 0, -.04, -.35, 0] },
  blue: { h: [0, -.08, 0], hr: [0, -.4, 0], ch: [-.02, -.35, 0], hd: [0, .7, .05], L: [.12, 1.42, .66], R: [-.34, 1.0, -.12], le: [.75, 1.1, .2], lh: 'open', lf: [.1, .85, .5], lb: [0, .4, -1], l: [.16, 0, .26, .1, 0], r: [-.2, 0, -.22, -.6, 0] },
  red: { h: [0, -.12, .04], hr: [.02, .5, 0], ch: [0, .35, 0], hd: [0, -.8, 0], L: [.3, 1.05, -.2], R: [-.02, 1.52, .72], re: [-.7, 1.2, .2], rh: 'sign', rb: [-1, .3, 0], l: [.18, 0, .34, .1, 0], r: [-.2, 0, -.34, -.7, 0], lk: [.2, .5, 1.4] },
  redHit: { h: [0, -.14, -.12], hr: [-.12, .4, 0], ch: [-.1, .3, 0], hd: [0, -.65, 0], L: [.4, 1.0, -.35], R: [-.1, 1.72, .5], re: [-.7, 1.2, .1], rh: 'sign', rb: [-1, .3, 0], l: [.2, 0, .4, .1, 0], r: [-.22, 0, -.36, -.7, 0] },
  both: { h: [0, .02, 0], ch: [-.12, 0, 0], hd: [-.05, 0, 0], L: [.62, 1.5, .3], R: [-.62, 1.5, .3], le: [.7, 1, -.1], re: [-.7, 1, -.1], lh: 'open', rh: 'open', lf: [.4, .9, .2], rf: [-.4, .9, .2], lb: [0, 0, -1], rb: [0, 0, -1], l: [.12, .03, .06, .15, .5], r: [-.1, -.02, -.12, -.15, .8] },
  merge: { h: [0, .02, 0], ch: [.02, 0, 0], hd: [.06, 0, 0], L: [.16, 1.42, .52], R: [-.16, 1.42, .52], le: [.7, 1.15, .1], re: [-.7, 1.15, .1], lh: 'open', rh: 'open', lf: [-.2, .4, 1], rf: [.2, .4, 1], lb: [1, .3, 0], rb: [-1, .3, 0], l: [.12, .03, .06, .15, .5], r: [-.1, -.02, -.12, -.15, .8] },
  fire: { h: [0, -.12, .06], hr: [.06, .55, 0], ch: [.02, .4, 0], hd: [0, -.9, 0], L: [.36, 1.05, -.3], R: [0, 1.5, .82], re: [-.7, 1.2, .2], rh: 'open', rf: [0, .75, .6], rb: [0, .6, -1], l: [.18, 0, .4, .1, 0], r: [-.2, 0, -.42, -.7, 0], lk: [.2, .5, 1.5] },
  voidSign: { h: [0, -.02, 0], hd: [.02, 0, .05], ch: [-.02, -.05, 0], L: [.24, .94, .06], R: [-.09, 1.5, .34], le: [.62, 1.12, -.35], re: [-.62, 1.1, .1], rh: 'sign', rf: [.12, 1, .06], rb: [0, .05, -1], l: [.14, 0, .04, .25, 0], r: [-.14, 0, -.04, -.25, 0] },
  shrineSign: { h: [0, -.06, 0], hd: [.1, 0, 0], ch: [.03, 0, 0], L: [.045, 1.27, .36], R: [-.045, 1.27, .36], le: [.72, 1.1, .1], re: [-.72, 1.1, .1], lh: 'sign', rh: 'sign', lf: [-.12, 1, .3], rf: [.12, 1, .3], lb: [1, .1, .3], rb: [-1, .1, .3], l: [.21, 0, .05, .35, 0], r: [-.21, 0, -.05, -.35, 0] },
  float: { h: [0, .02, 0], hr: [-.05, 0, 0], ch: [-.12, 0, 0], hd: [-.06, 0, .06], L: [.55, 1.16, .22], R: [-.1, 1.5, .36], le: [.7, 1, -.2], re: [-.62, 1.1, .1], lh: 'open', rh: 'sign', rf: [.12, 1, .06], rb: [0, .05, -1], lf: [.8, .1, .5], lb: [0, -1, 0], l: [.1, .05, .05, .1, .75], r: [-.1, -.02, -.14, -.1, .95] },
  tired: { h: [.03, -.05, .02], hr: [.1, .05, .04], sp: [.12, 0, 0], ch: [.12, 0, .04], hd: [-.12, 0, .05], L: [.29, .9, .1], R: [-.3, .92, .12], l: [.17, 0, .06, .3, 0], r: [-.18, 0, -.06, -.3, 0] },
  sag: { h: [-.03, -.08, .03], hr: [.12, -.1, -.05], sp: [.16, 0, 0], ch: [.1, 0, -.05], hd: [-.2, .05, -.06], L: [.06, 1.08, .2], R: [-.34, .92, .1], le: [.6, 1.1, .1], lh: 'open', lb: [.2, .2, 1], l: [.2, 0, .1, .35, 0], r: [-.2, 0, -.06, -.35, 0] },
  // the giant
  gRise: { h: [0, -.1, 0], hr: [.35, 0, 0], sp: [.25, 0, 0], ch: [.2, 0, 0], hd: [.3, 0, 0], L: [.62, .75, .3], R: [-.62, .75, .3], le: [.9, 1.1, -.2], re: [-.9, 1.1, -.2], lh: 'open', rh: 'fist', l: [.2, 0, .1, .3, 0], r: [-.2, 0, -.05, -.3, 0] },
  gStand: { h: [0, -.06, 0], hr: [0, -.1, 0], ch: [-.12, 0, 0], hd: [.18, 0, 0], L: [.46, .92, .14], R: [-.5, .98, .2], le: [.9, 1.2, -.3], re: [-.9, 1.2, -.3], rh: 'fist', rb: [-.3, 1, 0], l: [.24, 0, .1, .35, 0], r: [-.24, 0, -.08, -.35, 0] },
  gLift: { h: [0, -.02, -.05], hr: [-.12, .45, 0], sp: [-.12, .2, 0], ch: [-.2, .35, 0], hd: [.3, -.8, 0], L: [.55, 1.25, .35], R: [-.42, 1.98, -.12], le: [.9, 1.1, 0], re: [-.8, 1.7, -.3], lh: 'open', rh: 'fist', rf: [-.2, .8, -.5], rb: [-1, 0, 0], l: [.24, 0, .3, .2, 0], r: [-.26, 0, -.3, -.6, 0] },
  gCut: { h: [0, -.3, .16], hr: [.35, -.4, 0], sp: [.3, -.2, 0], ch: [.3, -.3, 0], hd: [-.05, .7, 0], L: [.55, .95, -.35], R: [.12, .72, .72], le: [.9, 1.2, -.5], re: [-.7, 1.1, .3], lh: 'open', rh: 'fist', rf: [.15, -.25, 1], rb: [-1, 0, .1], l: [.24, 0, .42, .2, 0], r: [-.26, 0, -.4, -.6, .3], lk: [.3, .5, 1.5] },
  gPull: { h: [0, -.12, .2], hr: [.45, 0, .1], sp: [.2, 0, 0], ch: [.1, 0, 0], hd: [-.3, 0, 0], L: [.5, 1.2, .7], R: [-.5, 1.1, .7], le: [.9, 1, .2], re: [-.9, 1, .2], lh: 'open', rh: 'fist', l: [.2, .06, .4, .1, -.2], r: [-.22, .02, -.3, -.3, .5] },
  gFly: { h: [0, .1, -.1], hr: [-.7, 0, .2], sp: [.2, 0, 0], ch: [.2, 0, 0], hd: [.3, 0, 0], L: [.6, 1.5, .55], R: [-.6, 1.4, .6], le: [.8, 1, .3], re: [-.8, 1, .3], lh: 'open', rh: 'open', l: [.22, .3, .7, 0, -.4], r: [-.2, .1, .5, 0, -.2] }
};
for (const k in P) P[k] = mixPose(P[k], P[k], 0);

/* ---------- who is where: [t, pose, [x, y, z], yaw, ease, face, {pitch, roll}] ---------- */
const H = PI / 2, k0 = S;
const GO = [
  [0, 'pocket', [-3, 0, 0], H, 'x', 'calm'], [S[1], 'pocket', [-3, 0, 0], H, 's', 'calm'], [S[1] + 2.4, 'pocket', [-3, 0, 0], H, 'x', 'smile'],
  [S[2] + 1.1, 'pocket', [-3, 0, 0], H, 'x', 'smile'], [S[2] + 1.55, 'palm', [-3, 0, 0], H, 'o', 'smile'], [S[2] + 6.4, 'palm', [-3, 0, 0], H, 'l', 'stare'], [S[2] + 6.7, 'fire', [-2.85, 0, 0], H, 'O', 'fierce'], [S[2] + 7.6, 'guard', [-2.6, 0, 0], H, 's', 'smile'],
  // close combat
  [S[3] + .15, 'run', [-1.6, 0, 0], H, 'i', 'fierce'], [S[3] + .4, 'jab', [-.55, 0, 0], H, 'O', 'fierce'], [S[3] + .75, 'guard', [-.6, 0, 0], H, 's', 'stare'], [S[3] + 1.05, 'lean', [-.72, 0, .05], H, 'O', 'smile'], [S[3] + 1.45, 'guard', [-.62, 0, .1], H, 's', 'fierce'], [S[3] + 1.7, 'hook', [-.35, 0, .05], H, 'O', 'fierce'], [S[3] + 2.0, 'guard', [-.35, 0, 0], H, 's', 'fierce'], [S[3] + 2.35, 'kick', [-.1, 0, 0], H, 'O', 'shout'], [S[3] + 2.9, 'guard', [0, 0, 0], H, 's', 'stare'],
  [S[3] + 4.15, 'guard', [0, 0, 0], H, 's', 'stare'], [S[3] + 4.4, 'lean', [-1.7, 0, 0], H, 'O', 'smile'], [S[3] + 4.9, 'guard', [-1.8, 0, 0], H, 's', 'fierce'], [S[3] + 5.25, 'upper', [-.62, .05, 0], H, 'O', 'shout'], [S[3] + 5.75, 'upper', [-.6, .1, 0], H, 'l', 'fierce'],
  [S[3] + 5.95, 'heel', [1.15, 4.3, 0], -H, 'x', 'smile'], [S[3] + 6.45, 'heel', [1.1, 4.45, 0], -H, 's', 'smile'], [S[3] + 6.62, 'axe', [.9, 4.1, 0], -H, 'O', 'shout'], [S[3] + 7.0, 'axe', [.9, 3.6, 0], -H, 'l', 'fierce'], [S[3] + 7.5, 'land', [1.6, 0, 0], -H, 'i', 'stare'], [S[3] + 8.1, 'guard', [1.8, 0, 0], -H, 's', 'smile'], [S[3] + 8.75, 'run', [1.2, 0, 0], -H, 'i', 'shout'], [S[3] + 9.0, 'jab', [.62, 0, 0], -H, 'O', 'shout'], [S[3] + 10, 'jab', [.95, 0, 0], -H, 's', 'fierce'],
  // Dismantle, along the avenue
  [S[4] + .01, 'pocket', [0, 0, -4], 0, 'x', 'smile'], [S[4] + 1.75, 'pocket', [0, 0, -4], 0, 'l', 'stare'], [S[4] + 1.98, 'lean', [0, 0, -4], 0, 'O', 'stare'], [S[4] + 2.55, 'guard', [.2, 0, -4], .2, 's', 'fierce'], [S[4] + 2.75, 'flip', [.9, 1.9, -4.2], .3, 'o', 'fierce'], [S[4] + 3.35, 'flip', [1.6, .9, -4.6], .3, 's', 'stare', { roll: -6.283 }], [S[4] + 3.6, 'land', [1.8, 0, -4.8], .3, 'i', 'stare', { roll: -6.283 }], [S[4] + 5.4, 'land', [1.8, 0, -4.8], .3, 'l', 'stare', { roll: -6.283 }], [S[4] + 6.4, 'pocket', [1.8, 0, -4.8], .25, 's', 'calm', { roll: -6.283 }], [S[4] + 9, 'pocket', [1.8, 0, -4.8], .25, 'l', 'smile', { roll: -6.283 }],
  // Mahoraga
  [S[5] + .01, 'pocket', [0, 0, 8], PI, 'x', 'calm'], [S[5] + 6.6, 'pocket', [0, 0, 8], PI, 'l', 'stare'], [S[5] + 7.0, 'palm', [0, 0, 8], PI, 'o', 'smile'], [S[5] + 7.75, 'block', [0, 0, 8.1], PI, 'O', 'fierce'], [S[5] + 8.6, 'block', [0, 0, 11.4], PI, 'o', 'fierce'], [S[5] + 9.4, 'guard', [0, 0, 11.4], PI, 's', 'fierce'], [S[5] + 10, 'guard', [0, 0, 11.4], PI, 'l', 'smile'],
  // Blue, Red
  [S[6] + .01, 'blue', [0, 0, 8], PI, 'x', 'stare'], [S[6] + 3.6, 'blue', [0, 0, 8], PI, 'l', 'fierce'], [S[6] + 4.1, 'red', [0, 0, 8], PI, 's', 'fierce'], [S[6] + 5.3, 'red', [0, 0, 8], PI, 'l', 'smile'], [S[6] + 5.42, 'redHit', [0, 0, 8.25], PI, 'O', 'shout'], [S[6] + 8, 'redHit', [0, 0, 8.4], PI, 's', 'smile'],
  // Hollow Purple
  [S[7] + .01, 'both', [0, .5, 8], PI, 'x', 'calm'], [S[7] + 1.7, 'both', [0, 1.1, 8], PI, 's', 'stare'], [S[7] + 2.5, 'merge', [0, 1.2, 8], PI, 's', 'stare'], [S[7] + 3.7, 'merge', [0, 1.25, 8], PI, 'l', 'fierce'], [S[7] + 3.85, 'fire', [0, 1.1, 8.1], PI, 'O', 'shout'], [S[7] + 5.6, 'fire', [0, .5, 8.5], PI, 's', 'fierce'], [S[7] + 6.6, 'pocket', [0, 0, 8.5], PI, 's', 'calm'], [S[7] + 9, 'pocket', [0, 0, 8.5], PI, 'l', 'calm'],
  // Domain
  [S[8] + .01, 'pocket', [-3.2, 0, 4], H, 'x', 'calm'], [S[8] + .7, 'voidSign', [-3.2, 0, 4], H, 'o', 'stare'], [S[8] + 3.4, 'voidSign', [-3.2, 0, 4], H, 'l', 'stare'], [S[8] + 3.41, 'float', [0, .7, 0], .25, 'x', 'stare'], [S[8] + 11.6, 'float', [0, .9, 0], .1, 'l', 'fierce'], [S[8] + 11.62, 'land', [-3.2, 0, 3], H, 'x', 'shut'], [S[8] + 12.6, 'land', [-3.2, 0, 3], H, 'l', 'shut'], [S[8] + 14, 'tired', [-3.2, 0, 3], H, 's', 'calm'],
  [S[9] + .01, 'tired', [-3.2, 0, 3], H, 'x', 'calm'], [S[9] + 10, 'tired', [-3.2, 0, 3], H, 'l', 'smile']
];
const SU = [
  [0, 'proud', [3, 0, 0], -H, 'x', 'calm'], [S[1] + 5, 'proud', [3, 0, 0], -H, 's', 'calm'], [S[1] + 6.2, 'proud', [3, 0, 0], -H, 's', 'smile'],
  [S[2] + .35, 'guard', [3, 0, 0], -H, 's', 'fierce'], [S[2] + .75, 'run', [1.2, 0, 0], -H, 'i', 'fierce'], [S[2] + 1.5, 'run', [-1.0, 0, 0], -H, 'l', 'shout'], [S[2] + 1.72, 'jab', [-1.66, 0, 0], -H, 'o', 'shout'], [S[2] + 6.5, 'jab', [-1.72, 0, 0], -H, 'l', 'stare'], [S[2] + 6.8, 'gut', [.6, .35, 0], -H, 'O', 'shout'], [S[2] + 7.5, 'land', [2.2, 0, 0], -H, 'o', 'fierce'], [S[2] + 8, 'guard', [2.0, 0, 0], -H, 's', 'smile'],
  [S[3] + .3, 'guard', [.9, 0, 0], -H, 'i', 'fierce'], [S[3] + .42, 'block', [.72, 0, 0], -H, 'O', 'fierce'], [S[3] + .75, 'guard', [.7, 0, 0], -H, 's', 'fierce'], [S[3] + 1.02, 'jab', [.42, 0, 0], -H, 'O', 'shout'], [S[3] + 1.4, 'guard', [.6, 0, 0], -H, 's', 'fierce'], [S[3] + 1.72, 'hurt', [.72, 0, 0], -H, 'O', 'shout'], [S[3] + 2.1, 'guard', [.9, 0, 0], -H, 's', 'fierce'], [S[3] + 2.38, 'gut', [1.3, .12, 0], -H, 'O', 'shout'], [S[3] + 2.95, 'land', [4.6, 0, 0], -H, 'o', 'fierce'],
  [S[3] + 3.4, 'land', [4.7, 0, 0], -H, 'l', 'smile'], [S[3] + 3.9, 'slam', [2.6, 3.2, 0], -H, 'o', 'fierce'], [S[3] + 4.38, 'land', [.1, 0, 0], -H, 'I', 'shout'], [S[3] + 4.95, 'guard', [.2, 0, 0], -H, 's', 'fierce'], [S[3] + 5.27, 'hurt', [.25, .4, 0], -H, 'O', 'shout', { pitch: -.3 }], [S[3] + 6.6, 'hurt', [.3, 3.5, 0], -H, 'o', 'shut', { pitch: -1.2 }], [S[3] + 6.95, 'down', [-.4, 0, 0], -H, 'I', 'shout', { pitch: 0 }], [S[3] + 7.7, 'down', [-1.2, 0, 0], H, 'x', 'stare'], [S[3] + 8.2, 'land', [-1.4, 0, 0], H, 's', 'smile'], [S[3] + 8.75, 'run', [-1.2, 0, 0], H, 'i', 'shout'], [S[3] + 9.0, 'jab', [-.62, 0, 0], H, 'O', 'shout'], [S[3] + 10, 'jab', [-.95, 0, 0], H, 's', 'fierce'],
  [S[4] + .01, 'proud', [0, 0, 6], PI, 'x', 'calm'], [S[4] + .5, 'proud', [0, 0, 6], PI, 'l', 'calm'], [S[4] + 1.2, 'point', [0, 0, 6], PI, 's', 'smile'], [S[4] + 1.7, 'point', [0, 0, 6], PI, 'l', 'smile'], [S[4] + 1.86, 'sweep', [0, 0, 5.9], PI, 'O', 'fierce'], [S[4] + 2.35, 'point', [0, 0, 5.9], PI, 's', 'fierce'], [S[4] + 2.6, 'sweep', [0, 0, 5.8], PI, 'O', 'shout'], [S[4] + 3.2, 'point', [0, 0, 5.8], PI, 's', 'fierce'], [S[4] + 3.45, 'sweep', [0, 0, 5.7], PI, 'O', 'shout'], [S[4] + 6.6, 'proud', [0, 0, 5.7], PI, 's', 'calm'], [S[4] + 9, 'proud', [0, 0, 5.7], PI, 'l', 'smile'],
  [S[5] + .01, 'proud', [2.6, 0, -3], .15, 'x', 'calm'], [S[5] + .8, 'shadow', [2.6, 0, -3], .15, 'o', 'smile'], [S[5] + 2.6, 'shadow', [2.6, 0, -3], .15, 'l', 'fierce'], [S[5] + 3.6, 'proud', [2.6, 0, -3], .15, 's', 'smile'], [S[5] + 10, 'proud', [2.6, 0, -3], .15, 'l', 'smile'],
  [S[6] + 1.6, 'proud', [5.2, 0, -5], .4, 'x', 'calm'], [S[6] + 2.2, 'block', [5.0, 0, -4.4], .4, 'o', 'stare'], [S[6] + 5.4, 'block', [4.8, 0, -4], .4, 'l', 'stare'], [S[6] + 5.9, 'gut', [8.4, .4, -8], .4, 'O', 'shout'], [S[6] + 6.8, 'land', [9.6, 0, -9.5], .5, 's', 'fierce'], [S[6] + 8, 'guard', [9.6, 0, -9.5], .5, 's', 'fierce'],
  [S[7] + 3.8, 'guard', [9.6, 0, -9.5], .5, 'x', 'stare'], [S[7] + 4.3, 'flip', [12.4, 1.8, -9], .6, 'o', 'shout'], [S[7] + 5, 'land', [13.4, 0, -8.4], .8, 'i', 'fierce'], [S[7] + 9, 'land', [13.4, 0, -8.4], .8, 'l', 'smile'],
  [S[8] + .01, 'proud', [3.2, 0, 4], -H, 'x', 'calm'], [S[8] + .9, 'shrineSign', [3.2, 0, 4], -H, 'o', 'smile'], [S[8] + 3.4, 'shrineSign', [3.2, 0, 4], -H, 'l', 'fierce'], [S[8] + 3.41, 'shrineSign', [0, .02, -1], -.15, 'x', 'fierce'], [S[8] + 7.4, 'shrineSign', [0, .02, -1], -.1, 'l', 'fierce'], [S[8] + 8.2, 'sweep', [0, .02, -1], -.1, 'o', 'shout'], [S[8] + 11.4, 'point', [0, .02, -1], -.1, 's', 'fierce'], [S[8] + 11.62, 'land', [3.2, 0, 3], -H, 'x', 'shut'], [S[8] + 12.9, 'land', [3.2, 0, 3], -H, 'l', 'shut'], [S[8] + 14, 'sag', [3.2, 0, 3], -H, 's', 'calm'],
  [S[9] + .01, 'sag', [3.2, 0, 3], -H, 'x', 'calm'], [S[9] + 10, 'sag', [3.2, 0, 3], -H, 'l', 'smile']
];
const GI = [
  [S[5] + 1.6, 'gRise', [0, -8.4, -9], 0, 'x'], [S[5] + 3.4, 'gRise', [0, -1.6, -9], 0, 'o'], [S[5] + 4.4, 'gStand', [0, 0, -9], 0, 's'], [S[5] + 6.3, 'gStand', [0, 0, -9], 0, 'l'], [S[5] + 7.1, 'gLift', [0, 0, -1.4], 0, 's'], [S[5] + 7.5, 'gLift', [0, 0, -.6], 0, 'l'], [S[5] + 7.72, 'gCut', [0, 0, .6], 0, 'O'], [S[5] + 8.6, 'gCut', [0, 0, 3.4], 0, 'o'], [S[5] + 10, 'gStand', [0, 0, 3], 0, 's'],
  [S[6] + .01, 'gStand', [0, 0, -9], 0, 'x'], [S[6] + 1.2, 'gStand', [0, 0, -9], 0, 'l'], [S[6] + 2, 'gPull', [0, 0, -7.6], 0, 's'], [S[6] + 4.6, 'gPull', [0, 0, -2.5], 0, 'i'], [S[6] + 5.42, 'gLift', [0, 0, -1.8], 0, 's'], [S[6] + 6.0, 'gFly', [0, 2.6, -10], 0, 'O'], [S[6] + 7.2, 'gFly', [0, .3, -17], 0, 's'], [S[6] + 8, 'gStand', [0, 0, -17], 0, 's'],
  [S[7] + .01, 'gStand', [0, 0, -17], 0, 'x'], [S[7] + 3.8, 'gLift', [0, 0, -13], 0, 's'], [S[7] + 9, 'gLift', [0, 0, -13], 0, 'l']
];
function act(keys, t) {
  let i = keys.length - 1; while (i > 0 && t < keys[i][0]) i--; const a = keys[i], b = keys[i + 1]; if (!b || t < a[0]) return { pose: P[a[1]], pos: a[2], yaw: a[3], face: a[5], pitch: a[6]?.pitch || 0, roll: a[6]?.roll || 0 };
  const u = clamp((t - a[0]) / (b[0] - a[0])), e = E[b[4]](u), m = b[4] === 'x' ? 0 : e;
  return { pose: mixPose(P[a[1]], P[b[1]], m), pos: a[2].map((v, k) => lerp(v, b[2][k], m)), yaw: lerp(a[3], b[3], m), face: u > .35 && b[4] !== 'x' ? b[5] : a[5], pitch: lerp(a[6]?.pitch || 0, b[6]?.pitch || 0, m), roll: lerp(a[6]?.roll || 0, b[6]?.roll || 0, m) };
}

/* ---------- cameras: a → b over the shot; on: positions relative to a fighter ---------- */
const SHOTS = [
  { t: 0, a: [5, 80, 56, 0, 4, -26, 42], b: [3, 34, 40, 0, 5, -16, 42], e: 's' },
  { t: 3.4, a: [.2, .22, 9.5, 0, 1.5, 0, 34], b: [-.1, .3, 7.6, 0, 1.35, 0, 36], e: 'l' },
  { t: S[1], a: [-1.45, 1.52, .95, -3, 1.66, 0, 30], b: [-1.8, 1.62, .66, -3, 1.71, 0, 25], e: 's' },
  { t: S[1] + 2.6, a: [1.2, 1.66, .85, 3, 1.62, 0, 32], b: [1.6, 1.72, .7, 3, 1.70, 0, 25], e: 's' },
  { t: S[1] + 5, a: [-5.1, 1.1, 1.5, 3, 1.35, -.5, 34], b: [-4.7, 1.2, 1.2, 3, 1.3, -.4, 36], e: 'l' },
  { t: S[2], a: [6.6, .7, 2.4, -2, 1.3, -.2, 40], b: [2.2, .8, 2.6, -2.4, 1.3, 0, 46], e: 'i' },
  { t: S[2] + 1.6, a: [-1.7, 1.35, 3.2, -2.25, 1.38, 0, 34], b: [-2.1, 1.42, 2.3, -2.42, 1.44, 0, 32], e: 'o' },
  { t: S[2] + 3.3, orbit: [-2.3, 1.42, 0, 2.7, 1.55, 1.2, -1.15], fov: [36, 40], e: 's', dur: 2.6 },
  { t: S[2] + 5.9, a: [-3.7, 1.75, .5, -1.4, 1.42, 0, 44], b: [-3.6, 1.72, .42, -1.4, 1.42, 0, 38], e: 'l' },
  { t: S[2] + 6.62, a: [-4.6, 1.0, 3.6, .4, 1.0, 0, 48], b: [-4.0, 1.1, 4.4, 1.2, .95, 0, 44], e: 'o' },
  { t: S[3], a: [-.6, 1.25, 3.3, 0, 1.2, 0, 40], b: [.1, 1.2, 2.7, .05, 1.25, 0, 40], e: 'l' },
  { t: S[3] + 1.5, a: [2.4, 1.5, 1.9, 0, 1.3, 0, 42], b: [2.5, .9, 2.4, .5, 1.1, 0, 44], e: 'l' },
  { t: S[3] + 2.36, a: [-1.7, .45, 2.4, 1.4, 1.1, 0, 52], b: [.4, .5, 3.4, 4.2, .8, 0, 46], e: 'o' },
  { t: S[3] + 3.45, a: [-1.6, .3, 2.6, 2.4, 2.6, 0, 56], b: [-2.2, .35, 3.4, .2, 1.2, 0, 56], e: 's' },
  { t: S[3] + 4.75, a: [.2, .5, 2.5, -.4, 1.2, 0, 46], b: [.5, .28, 2.6, .1, 2.2, 0, 54], e: 'o' },
  { t: S[3] + 5.8, a: [-2.6, 7.0, 3.9, .75, 4.75, 0, 50], b: [-2.1, 6.9, 3.5, .75, 4.85, 0, 46], e: 'l' },
  { t: S[3] + 6.6, a: [-2.4, .5, 5.0, .2, 2.4, 0, 58], b: [-2.0, .6, 5.6, -.1, .8, 0, 52], e: 'o' },
  { t: S[3] + 7.75, a: [-3.0, .8, 1.3, 1.2, 1.1, 0, 40], b: [-2.8, .9, 2.0, .4, 1.15, 0, 44], e: 's' },
  { t: S[3] + 8.7, a: [0, .7, 4.0, 0, 1.3, 0, 46], b: [0, 1.0, 3.0, 0, 1.42, 0, 38], e: 'O' },
  { t: S[4], a: [-.95, 1.76, 4.75, .15, 1.6, 6.1, 34], b: [-.75, 1.76, 4.6, .1, 1.62, 6.1, 31], e: 's' },
  { t: S[4] + 1.5, a: [1.5, 1.5, 9.4, -.1, 1.5, -4, 42], b: [1.3, 1.4, 8.6, -.1, 1.7, -6, 44], e: 'l' },
  { t: S[4] + 2.62, a: [-2.6, .8, -.5, 1.0, 2.0, -5, 54], b: [-2.2, .7, -.1, 1.5, 1.5, -5.5, 54], e: 'l' },
  { t: S[4] + 3.5, a: [2.6, .7, 3.4, -3, 15, -40, 56], b: [2.4, .55, 5.2, -2, 13, -40, 58], e: 'l' },
  { t: S[4] + 5.7, a: [-9, 24, 22, 2, 18, -40, 46], b: [-12, 21, 26, 2, 14, -40, 46], e: 'l' },
  { t: S[4] + 7.4, a: [1.1, 1.0, 3.5, -.1, 1.45, 6.0, 40], b: [.75, 1.62, 4.35, 0, 1.64, 5.8, 32], e: 'l' },
  { t: S[5], a: [1.7, 1.55, -.9, 2.62, 1.46, -3, 38], b: [1.95, 1.5, -1.2, 2.62, 1.42, -3, 34], e: 's' },
  { t: S[5] + 1.55, a: [-5.5, .6, 1.5, 0, 1.6, -9, 48], b: [-5.8, .55, 2.4, 0, 4.2, -9, 54], e: 's' },
  { t: S[5] + 4.2, a: [1.4, .8, 10.8, -.4, 4.4, -8, 50], b: [1.1, .9, 10.4, -.3, 4.8, -8, 48], e: 'l' },
  { t: S[5] + 5.5, a: [-2.6, 5.6, -2.6, 0, 7.35, -9, 38], b: [-2.0, 6.0, -3.4, 0, 7.5, -9, 34], e: 'l' },
  { t: S[5] + 6.6, a: [-6.5, .9, 8.6, 0, 3.6, 2, 56], b: [-6.2, .8, 9.4, 0, 3.2, 4, 56], e: 'l' },
  { t: S[5] + 7.7, a: [3.2, .6, 10.2, -.2, 1.9, 6.4, 54], b: [3.4, .7, 13.2, -.4, 2.6, 7, 54], e: 'o' },
  { t: S[5] + 9.0, a: [.75, 1.7, 9.95, 0, 1.6, 11.4, 34], b: [.65, 1.68, 10.1, 0, 1.62, 11.4, 30], e: 's' },
  { t: S[6], a: [-2.6, 1.25, 5.6, .1, 1.45, 7.55, 38], b: [-2.2, 1.3, 5.5, .05, 1.46, 7.45, 36], e: 's' },
  { t: S[6] + 1.7, a: [2.4, 1.0, 11.4, -.5, 2.4, 0, 52], b: [1.9, 1.1, 10.9, -.4, 2.4, 1, 48], e: 's' },
  { t: S[6] + 3.9, a: [-1.5, 1.5, 5.3, .05, 1.54, 7.6, 38], b: [-1.2, 1.52, 5.4, .05, 1.55, 7.6, 33], e: 's' },
  { t: S[6] + 5.36, a: [5.5, 1.1, 10.5, -.5, 2.8, -2, 54], b: [6.8, 1.7, 12.6, -.5, 3.4, -8, 52], e: 'o' },
  { t: S[7], a: [0, .85, 4.2, 0, 2.0, 8, 44], b: [0, 1.4, 4.9, 0, 2.3, 8, 40], e: 's' },
  { t: S[7] + 2.2, a: [-1.5, 2.5, 5.2, 0, 2.66, 7.5, 42], b: [-1.1, 2.55, 5.0, 0, 2.7, 7.4, 38], e: 's' },
  { t: S[7] + 3.8, a: [3.0, 1.1, 12.2, -.4, 3.4, -4, 58], b: [4.2, 2.3, 15.5, -.4, 4.2, -14, 56], e: 'o' },
  { t: S[7] + 4.62, a: [0, 13, 25, 0, 4, -26, 50], b: [0, 21, 32, 0, 3, -34, 46], e: 's' },
  { t: S[8], a: [-1.85, 1.5, 4.55, -3.05, 1.58, 4, 34], b: [-2.1, 1.54, 4.4, -3.05, 1.6, 4, 28], e: 's' },
  { t: S[8] + 1.35, a: [1.65, 1.62, 4.8, 3.0, 1.46, 4, 36], b: [1.9, 1.62, 4.6, 3.0, 1.52, 4, 30], e: 's' },
  { t: S[8] + 2.45, a: [0, 5, 30, 0, 5, 0, 44], b: [0, 6, 36, 0, 6, 0, 46], e: 's' },
  { t: S[8] + 3.4, a: [0, 1, 6, 0, 1.6, 0, 40], b: [0, 1, 5, 0, 1.6, 0, 40], e: 'l' },
  { t: S[8] + 11.62, a: [-.4, .5, 11.5, 0, 1.7, -4, 40], b: [.2, .6, 10.4, 0, 1.6, -4, 40], e: 'l' },
  { t: S[9], a: [-1.7, 1.52, 4.3, -3.1, 1.56, 3, 32], b: [-1.85, 1.55, 4.1, -3.1, 1.57, 3, 30], e: 'l' },
  { t: S[9] + 2.4, a: [1.7, 1.46, 4.3, 3.05, 1.48, 3, 32], b: [1.85, 1.5, 4.1, 3.05, 1.5, 3, 30], e: 'l' },
  { t: S[9] + 4.6, a: [0, 1.0, 11, 0, 1.9, -10, 42], b: [0, 11, 30, 0, 5, -20, 42], e: 's' }
];
const voidCam = t => { const u = clamp((t - S[8] - 3.4) / 8); return [lerp(-.7, .9, u), lerp(.75, 1.25, u), lerp(5.4, 3.3, E.s(u)), 0, lerp(2.0, 2.3, u), 0, lerp(42, 36, u)]; };
const shrineCam = t => { const u = clamp((t - S[8] - 3.4) / 8); return [lerp(1.1, -.7, u), lerp(.55, .95, u), lerp(6.4, 3.2, E.s(u)), 0, lerp(1.9, 1.75, u), -1, lerp(46, 38, u)]; };

/* ---------- hits ---------- */
const at3 = S[3], BLUE = '#5aa8ff', RED = '#ff4a5e', WARM = '#ffd9a0';
const HITS = [ // t, x, y, z, power, colour, dir, ground
  [S[2] + 1.72, -2.45, 1.46, 0, .5, '#9fd8ff', [-1, 0, 0]], [S[2] + 6.66, -1.9, 1.4, 0, 1.25, '#9fd8ff', [1, .1, 0]], [S[2] + 7.42, 2.1, .05, 0, .8, WARM, [1, .4, 0], true],
  [at3 + .42, .36, 1.48, .1, .75, WARM, [1, 0, 0]], [at3 + 1.72, .42, 1.6, .05, .85, WARM, [.6, .2, -.6]], [at3 + 2.38, 1.0, 1.2, 0, 1.15, BLUE, [1, .1, 0]], [at3 + 2.95, 4.5, .05, 0, .7, WARM, [1, .3, 0], true], [at3 + 4.38, -.2, .05, 0, 1.7, RED, [0, 1, 0], true], [at3 + 5.27, .06, 1.75, 0, 1.0, BLUE, [0, 1, 0]], [at3 + 6.63, .32, 3.9, 0, 1.0, BLUE, [0, -1, 0]], [at3 + 6.95, -.5, .05, 0, 1.9, WARM, [0, 1, 0], true], [at3 + 9.0, 0, 1.46, 0, 1.6, '#e9d6ff', [0, .3, 1]], [at3 + 9.02, 0, .05, 0, 1.9, '#c8a8ff', [0, 1, 0], true],
  [S[4] + 3.6, 1.8, .05, -4.8, .7, WARM, [0, 1, 0], true], [S[5] + 4.35, 0, .05, -8, 1.7, '#8a6cff', [0, 1, 0], true], [S[5] + 7.75, 0, 1.6, 7.3, 1.9, '#ffe6a8', [0, .4, 1]], [S[5] + 7.78, 0, .05, 7, 1.8, WARM, [0, 1, 0], true],
  [S[6] + 5.45, 0, 3.0, -.6, 2.6, '#ff5a4a', [0, .1, -1]], [S[6] + 5.47, 0, .05, 1, 2.4, '#ff7a5a', [0, 1, 0], true], [S[6] + 7.2, 0, .05, -17, 2.0, WARM, [0, 1, 0], true], [S[7] + 5.0, 13.4, .05, -8.4, .7, WARM, [0, 1, 0], true]
];
const cy = S[4], SL = [ // slashes that cross the frame
  [cy + 1.86, 0, 1.75, 3.5, .10, 9, 0, .10], [cy + 1.94, 0, 1.72, -3.2, .06, 16, 0, .18], [cy + 2.04, 0, 5, -16, .12, 52, 0, .5], [cy + 2.6, .2, 1.6, 2.2, -.8, 9, 0, .12], [cy + 2.68, 0, 1.9, -3.4, -.7, 14, 0, .2], [cy + 2.8, .4, 1.4, -4.2, .9, 14, 0, .2], [cy + 2.92, -.4, 2.3, -4.6, -.2, 18, 0, .2], [cy + 3.05, .8, 1.2, -5.2, .5, 16, 0, .2], [cy + 3.5, 0, 12, -14, .32, 90, 0, 1.0]
];
const SHL = []; { const r = FXL.rng(77); for (let i = 0; i < 46; i++) SHL.push([S[8] + 5.2 + i * .135 + r() * .1, (r() - .5) * 9, .6 + r() * 5, -3.5 - r() * 7, (r() - .5) * 2.6, 6 + r() * 12, (r() - .5) * .6, .07 + r() * .12]); }

/* ---------- sound ---------- */
let ac, bus, noise, drone, wetG;
const voice = narration('narration.mp3', [[1.6,4.0],[8.6,11.6],[16.3,18.6],[22.5,24.5],[33.1,35.2],[42.6,47.2],[53.0,56.0],[59.8,63.3],[68.9,72.5],[83.2,85.9]]);
function audio() { ac = new (window.AudioContext || window.webkitAudioContext)(); const c = ac.createDynamicsCompressor(); bus = ac.createGain(); bus.gain.value = .55; bus.connect(c).connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; drone = ac.createGain(); drone.gain.value = 0; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 240; for (const h of [55, 55.4, 82.4, 110.7]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h; const g = ac.createGain(); g.gain.value = .07; o.connect(g).connect(f); o.start(); } f.connect(drone).connect(bus); const rs = ac.createBufferSource(), rf = ac.createBiquadFilter(); rs.buffer = noise; rs.loop = true; rf.type = 'highpass'; rf.frequency.value = 1700; wetG = ac.createGain(); wetG.gain.value = 0; rs.connect(rf).connect(wetG).connect(bus); rs.start(); }
const env = (v, a, d) => { const g = ac.createGain(), n = ac.currentTime; g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(v, n + a); g.gain.exponentialRampToValueAtTime(.0001, n + a + d); g.connect(bus); return g; };
const hiss = (v, a, d, type, f0, f1, q = 1) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), n = ac.currentTime; s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, n); f.frequency.exponentialRampToValueAtTime(f1, n + a + d); s.connect(f).connect(env(v, a, d)); s.start(n, Math.random()); s.stop(n + a + d + .05); };
const tone = (v, a, d, type, f0, f1) => { const o = ac.createOscillator(), n = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + a + d); o.connect(env(v, a, d)); o.start(); o.stop(n + a + d + .05); };
const FX = {
  hit: k => { tone(.9 * min(1.2, k), .004, .32, 'sine', 170, 38); hiss(.45 * k, .002, .16, 'lowpass', 3800, 300); hiss(.16 * k, .001, .05, 'highpass', 5200, 3000); }, boom: () => { tone(1, .01, 1.9, 'sine', 90, 24); hiss(.6, .01, 1.5, 'lowpass', 1500, 70); hiss(.2, .3, 2, 'lowpass', 420, 90); }, whoosh: () => hiss(.22, .12, .22, 'bandpass', 500, 2600, 1.2), step: () => { hiss(.18, .004, .14, 'lowpass', 1600, 300); tone(.12, .003, .08, 'sine', 130, 70); },
  cut: () => { hiss(.3, .01, .22, 'bandpass', 7800, 2100, 5); tone(.07, .003, .35, 'triangle', 2700, 2300); }, tick: () => { tone(.4, .002, .5, 'triangle', 620, 610); tone(.24, .002, .9, 'sine', 1240, 1225); tone(.3, .002, .12, 'square', 90, 60); }, rise: () => { tone(.22, 1.7, .25, 'sawtooth', 60, 520); hiss(.2, 1.7, .2, 'bandpass', 200, 4200, 2); }, rumble: () => hiss(.6, .7, 2.2, 'lowpass', 130, 80), collapse: () => { hiss(.7, .5, 4.2, 'lowpass', 380, 70); hiss(.12, .4, 3, 'bandpass', 2400, 700, .7); tone(.5, .3, 3.2, 'sine', 52, 28); },
  bell: () => { for (const f of [220, 331, 442, 667]) tone(.13, .02, 3.6, 'sine', f, f * .997); }, freeze: () => { tone(.16, .02, 2.6, 'sine', 1760, 1700); tone(.1, .05, 3.4, 'sine', 2217, 2210); }, pull: () => { tone(.4, .8, 2.6, 'sine', 120, 42); hiss(.25, 1.2, 1.8, 'bandpass', 900, 140, 1.5); }, glass: () => { for (let i = 0; i < 7; i++) tone(.07, .002 + i * .013, .5 + i * .12, 'triangle', 2100 + i * 511, 1900 + i * 470); hiss(.4, .004, .9, 'highpass', 3000, 6500); }
};
const CUES = [...HITS.map(h => [h[0], h[4] > 1.5 ? 'boom' : 'hit', h[4]]), ...SL.map(([a]) => [a, 'cut']), ...SHL.filter((_, i) => i % 3 === 0).map(([a]) => [a, 'cut']), [S[2] + 1.75, 'freeze'], [S[2] + .7, 'whoosh'], [at3 + .2, 'whoosh'], [at3 + 1, 'whoosh'], [at3 + 2.2, 'whoosh'], [at3 + 3.6, 'whoosh'], [at3 + 5.95, 'whoosh'], [at3 + 8.6, 'whoosh'], [cy + 3.7, 'collapse'], [S[5] + 1.6, 'rumble'], [S[5] + 5.7, 'tick'], [S[5] + 6.2, 'tick'], [S[5] + 7.3, 'whoosh'], [S[6] + .3, 'pull'], [S[6] + 3.7, 'rise'], [S[7] + 2, 'rise'], [S[7] + 4.4, 'collapse'], [S[8] + 1, 'bell'], [S[8] + 2.5, 'boom'], [S[8] + 9.6, 'rise'], [S[8] + 11.6, 'glass'], [S[8] + 11.62, 'boom'], [S[9] + 1.2, 'bell']].sort((a, b) => a[0] - b[0]);

/* ---------- run ---------- */
async function start() {
  const R = new THREE.WebGLRenderer({ canvas: view, antialias: false, powerPreference: 'high-performance' }); R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = true; R.info.autoReset = false;
  const cast = await loadCast(new URL('fighters.bin', import.meta.url)), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, .08, 1600), post = FXL.post(R), O = post.out;
  const city = createCity({ quality: innerWidth < 800 ? .6 : 1 }); scene.add(city.group, city.lights);
  const G = new Fighter(cast, 'gojo'), K = new Fighter(cast, 'sukuna'), M = new Fighter(cast, 'giant', { scale: 3.9 }); scene.add(G.root, K.root, M.root); M.ink.uniforms.uInk.value = 2.2;
  const voidW = FXL.voidWorld(), shrW = FXL.shrineWorld(); scene.add(voidW, shrW);
  const fxCity = new THREE.Group(), fxShr = new THREE.Group(); scene.add(fxCity, fxShr);
  const inf = FXL.infinity(fxCity), slash = FXL.cuts(fxCity, SL), shSlash = FXL.cuts(fxShr, SHL), hits = FXL.impacts(fxCity, calm ? HITS.map(h => h.map((v, i) => i === 4 ? v * .4 : i === 5 ? '#5b6488' : v)) : HITS), pool = FXL.shadowPool(fxCity), blue = FXL.orb(fxCity), red = FXL.orb(fxCity), purple = FXL.orb(fxCity), rub = FXL.rubble(fxCity), rubP = rub.place, bolt = FXL.bolts(fxCity, 12, new THREE.Color(2.4, 1.7, 3.2)), trG = FXL.trail(fxCity, new THREE.Color(.35, .9, 2.8)), trK = FXL.trail(fxCity, new THREE.Color(2.6, .35, .5)), dA = FXL.dome(fxCity, [.04, .12, .5], [.6, 1.4, 3]), dB = FXL.dome(fxCity, [.5, .02, .03], [3, .5, .25]), eye1 = FXL.glow(scene), eye2 = FXL.glow(scene);
  const blob = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } }, vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float k;varying vec2 q;void main(){float r=length(q);gl_FragColor=vec4(0.,0.,.01,smoothstep(1.,.1,r)*k);}' })); m.renderOrder = 2; scene.add(m); return m; });
  let W = 0, Hh = 0, Q = 1; const size = () => { const r = min(devicePixelRatio || 1, 1.5) * Q, w = view.clientWidth || 2, h = view.clientHeight || 2, k = min(1, 1920 / (w * r)); R.setPixelRatio(1); W = max(2, floor(w * r * k)); Hh = max(2, floor(h * r * k)); R.setSize(W, Hh, false); post.setSize(W, Hh); city.setSize(W, Hh); cam.aspect = W / Hh; }; new ResizeObserver(size).observe(view); size();

  const gp = t => act(GO, t).pos, kp = t => act(SU, t).pos, v1 = V(0, 0, 0), v2 = V(0, 0, 0), v3 = V(0, 0, 0);
  const TITLE = [{ pose: P.pocket, pos: [1.25, 0, .5], yaw: .1, face: 'smile' }, { pose: P.proud, pos: [2.75, 0, -.7], yaw: -.45, face: 'smile' }].map(v => ({ pitch: 0, roll: 0, ...v }));
  const place = (F, keys, t, still) => { const a = still || act(keys, t), b = still || act(keys, t - .09), sw = [0, 1, 2].map(i => clamp((a.pos[i] - b.pos[i]) / .09 * .09, -.8, .8)); for (let i = 0; i < 3; i++) if (abs(a.pos[i] - b.pos[i]) > 1.6) sw[0] = sw[1] = sw[2] = 0; F.set({ ...a, sway: sw, t }); return a; };
  const setCam = (c, roll = 0) => { cam.position.set(c[0], c[1], c[2]); const nar = clamp(1.5 / cam.aspect, 1, 1.75); cam.fov = 2 * Math.atan(Math.tan(c[6] * PI / 360) * pow(nar, .72)) * 180 / PI; cam.lookAt(c[3], c[4], c[5]); if (roll) cam.rotateZ(roll); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); light.uPx.value = 2 * Math.tan(cam.fov * PI / 360) / Hh * (Hh / 760); };
  const shot = t => { let i = SHOTS.length - 1; while (i && t < SHOTS[i].t) i--; const s = SHOTS[i], end = s.dur ? s.t + s.dur : (SHOTS[i + 1]?.t ?? S.at(-1)), u = E[s.e](clamp((t - s.t) / (end - s.t))); if (s.orbit) { const [x, y, z, r, h, a, b] = s.orbit, q = lerp(a, b, u); return { i, c: [x + sin(q) * r, h + .25 * sin(u * PI), z + cos(q) * r, x, y, z, lerp(s.fov[0], s.fov[1], u)] }; } return { i, c: s.a.map((v, k) => lerp(v, s.b[k], u)) }; };
  const eyeP = V(0, 0, 0), pulse = (t, a, up, dn) => t < a ? 0 : t < a + up ? (t - a) / up : exp(-(t - a - up) / dn);

  function draw(t, wall, idle) {
    const ch = (() => { let i = 9; while (i && t < S[i]) i--; return i; })(), dual = t >= S[8] + 3.4 && t < S[8] + 11.62, dawn = t >= S[8] + 11.62, { c, i: si } = shot(t);
    /* damage and weather */
    const fz0 = S[2] + 1.72, fz1 = S[2] + 6.62, frozen = t > fz0 && t < fz1, rainT = t < fz0 ? t : frozen ? fz0 + (t - fz0) * .012 : t - (fz1 - fz0);
    const ps = S[7] + 3.95, far = clamp((t - ps - .28) / 1.5), hot = clamp((t - ps - 1.7) / 5);
    const cp = { rain: dawn ? 0 : t > S[8] ? .7 : t > S[7] + 4 ? .25 : 1, freeze: frozen ? 1 : 0, rainT, dawn: dawn ? 1 : 0, power: t < S[7] + 3.9 ? 1 : lerp(1, .45, smooth(0, .6, t - S[7] - 3.9)), flash: [0, 0, 0], flashPos: [0, 2, 0], cut: clamp((t - (S[4] + 3.55)) / 5.2), trench: t < ps ? 0 : far < 1 ? far * .5 : .5 + hot * .5, dark: 0 };
    rub.place = f => rubP(f, eyeP);
    /* fighters */
    const g = place(G, GO, t, idle && TITLE[0]), k = place(K, SU, t, idle && TITLE[1]), gOn = t > S[5] + 1.6 && !(t > ps + .22); M.root.visible = gOn; if (gOn) { const a = act(GI, t); M.set({ pose: a.pose, pos: a.pos, yaw: a.yaw, t, breath: 1.4 }); const clk = [5.7, 6.2].reduce((s, o) => s + E.b(clamp((t - S[5] - o) / .28)), 0) + (t > S[6] + 5.5 ? E.b(clamp((t - S[6] - 7.5) / .3)) : 0); M.wheel.rotation.z = -clk * PI / 4; }
    G.root.visible = K.root.visible = true; if (t > S[6] && t < S[6] + 1.6 || t > S[7] && t < S[7] + 3.8) K.root.visible = false;
    /* light */
    const L = light; L.uKey.value.set(.45, .75, .5).normalize(); L.uKeyC.value.setRGB(.60, .62, .74); L.uAmb.value.setRGB(.30, .30, .50); L.uRimL.value.setRGB(.22, .5, 1.4); L.uRimR.value.setRGB(1.35, .28, .55); L.uFlat.value = 0; L.uFxC.value.setRGB(0, 0, 0); L.uFogD.value = .004;
    if (dawn) { L.uKey.value.set(.25, .35, -.6).normalize(); L.uKeyC.value.setRGB(.50, .39, .37); L.uAmb.value.setRGB(.27, .22, .33); L.uRimL.value.setRGB(1.0, .5, .3); L.uRimR.value.setRGB(1.0, .5, .3); }
    if (t >= S[4] && t < S[8]) L.uKey.value.set(.5, .7, ch === 4 ? .35 : -.25).normalize();
    /* effects */
    for (const m of [blue, red, purple]) m.hide(); bolt.visible = false; rub.visible = false; dA.visible = dB.visible = false; let fx = null; const fxl = (col, p, s) => { fx = [new THREE.Color(col).multiplyScalar(s * .2), p.clone()]; };
    const infK = (t > S[2] + 1.6 && t < S[2] + 6.75 ? smooth(1.6, 1.8, t - S[2]) * (1 + .5 * pulse(t, S[2] + 6.4, .15, .08)) * smooth(6.75, 6.66, t - S[2]) : 0) + (t > S[5] + 7.0 && t < S[5] + 7.82 ? smooth(7.0, 7.3, t - S[5]) : 0);
    if (ch === 5) inf.set(v1.set(0, 1.9, 7.15), v2.set(0, .35, 1).normalize(), wall * .4 + t * 1.2, infK * smooth(7.82, 7.74, t - S[5]) * 1.3, .13, 3.0); else inf.set(v1.set(-2.52, 1.46, 0), v2.set(-1, 0, 0), t * .5, infK, .075, 1.5);
    slash.at(t); hits.at(t); shSlash.at(t); pool.set(0, -9, 7.5, ch === 5 ? smooth(.9, 2.2, t - S[5]) * smooth(6.4, 5.0, t - S[5]) : 0, t);
    const fast = f => { const a = f(t), b = f(t - .05), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / .05; return d > 60 ? 0 : smooth(5, 14, d); }; trG.set(gp, t, fast(gp) * .9, .2); trK.set(kp, t, fast(kp) * .9, .2);
    if (ch === 2 && t > S[2] + 6.6) rub.place((r) => { const a = t - S[2] - 6.64; if (a > 1.4) return null; const s = (3 + 9 * r[0]) * a / (1 + a * 1.4), q = (r[1] - .5) * 1.1; return [-2 + cos(q) * s, max(.03, r[2] * 3.2 * a * 3 - 9 * a * a * (.4 + r[3])), sin(q) * s, .03 + .09 * r[4] * r[4], a * 9 * r[5]]; });
    if (ch === 3) { const boom = [[at3 + 4.38, -.2], [at3 + 6.95, -.5], [at3 + 9.02, 0]].filter(b => t > b[0]).at(-1); if (boom) rub.place(r => { const a = t - boom[0], f = r[0] * 6.283, s = (1 + 4.5 * r[1]) * (1 - exp(-a * 2.4)), vy = 2 + 6.5 * r[2]; const y = .03 + vy * a - 6.5 * a * a; return y < -1 ? [boom[1] + cos(f) * s, .03, sin(f) * s, .03 + .10 * r[4] * r[4], 3 * r[5]] : [boom[1] + cos(f) * s, max(.03, y), sin(f) * s, .03 + .11 * r[4] * r[4], a * 8 * r[5]]; }); }
    if (ch === 5 && t > S[5] + 7.75) rub.place(r => { const a = t - S[5] - 7.75, f = r[0] * 6.283, s = (1 + 5 * r[1]) * (1 - exp(-a * 2.4)), y = .03 + (2 + 7 * r[2]) * a - 6.5 * a * a; return [cos(f) * s, max(.03, y), 6.6 + sin(f) * s, .04 + .16 * r[4] * r[4], a * 6 * r[5]]; });
    if (ch === 6) {
      const u = t - S[6], bk = smooth(.2, 1.0, u) * smooth(4.1, 3.7, u); G.tip(0, v1); v1.addScaledVector(v2.set(0, .16, -.28), 1); const br = .16 + .5 * smooth(1.4, 3.4, u);
      if (bk > 0) { v1.z -= br * .8; blue.set(v1, br * bk, '#93cbff', '#1f6dff', t, 1.1, 6); fxl('#3f8dff', v1, 7 * bk); const c0 = v1.clone(); bolt.material.color.setRGB(.35, .8, 1.7); bolt.set(t, cam.position, (b, r) => b < 7 && bk > .5 ? [c0, V(c0.x + (r() - .5) * 3.4, c0.y + (r() - .5) * 3, c0.z + (r() - .5) * 3)] : null, .014);
        rub.place(r => { const a = max(0, u - .5 - r[0] * 1.6), f = r[1] * 6.283, q = clamp(a / (1.1 + r[2])), d = lerp(2.5 + 9 * r[3], br * 1.1, E.i(q)), h = lerp(.03, c0.y + (r[4] - .5) * 1.4, E.s(q)), sp = f + q * q * 5; return a <= 0 ? [c0.x + cos(f) * d, .02, c0.z - 1 + sin(f) * d, .02 + .10 * r[5] * r[5], 0] : [c0.x + cos(sp) * d, h, c0.z - (1 - q) + sin(sp) * d, (.03 + .15 * r[5] * r[5]) * smooth(1, .93, q), a * 7]; }); }
      const rk = smooth(3.9, 4.5, u); if (u > 3.9) { G.tip(1, v2); const fl = clamp((u - 5.32) / .12), rr = .1 + .2 * smooth(4.2, 5.3, u); v2.z -= .22; const p = v2.clone().lerp(V(0, 3.0, -1.2), fl); if (u < 5.47) { red.set(p, rr * rk * (1 + fl * 2), '#ffb59c', '#ff1d22', t, 1.2, -9); fxl('#ff4030', p, 7 * rk); bolt.material.color.setRGB(1.8, .3, .2); bolt.set(t, cam.position, (b, r) => b < 6 ? [p, V(p.x + (r() - .5) * 1.7, p.y + (r() - .5) * 1.7, p.z + (r() - .5) * 1.7)] : null, .012); } else { fxl('#ff5a40', V(0, 3, -1), 26 * exp(-(u - 5.47) * 2.2)); red.set(V(0, 3, -1.2 - (u - 5.47) * 13), (1.4 + (u - 5.47) * 7) * smooth(6.1, 5.6, u), '#ffd8c0', '#ff2418', t, 1.3, -5); rub.place(r => { const a = u - 5.47, s = (5 + 22 * r[0]) * (1 - exp(-a * 1.6)), q = (r[1] - .5) * 2.3; return [sin(q) * s, max(.03, r[2] * 11 * a - 6 * a * a + .1), 1 - cos(q) * s, .05 + .22 * r[4] * r[4], a * 8 * r[5]]; }); } }
    }
    if (ch === 7) {
      const u = t - S[7]; G.tip(0, v1); G.tip(1, v2); const mk = smooth(1.7, 2.7, u), mid = v3.addVectors(v1, v2).multiplyScalar(.5).add(V(0, .05, -.42)).clone(), a = v1.clone().add(V(0, .12, -.12)).lerp(mid, mk), b = v2.clone().add(V(0, .12, -.12)).lerp(mid, mk);
      if (u < 2.75) { const s = smooth(.05, .5, u); blue.set(a, .19 * s, '#93cbff', '#1f6dff', t, 1.15, 6); red.set(b, .19 * s, '#ffb59c', '#ff1d22', t, 1.15, -6); fxl(mk > .5 ? '#a050ff' : '#8090ff', mid, 4); const A0 = a.clone(), B0 = b.clone(); bolt.material.color.setRGB(1.1, .6, 1.9); bolt.set(t, cam.position, (n, r) => n < 5 && u > .9 ? [A0, B0] : null, .02); }
      if (u > 2.55 && u < 5.6) { const fl = u - 3.95, s = smooth(2.55, 3.1, u), p = fl > 0 ? V(0, lerp(mid.y, 5, smooth(0, .22, fl)), far > 0 ? -14 - 586 * pow(far, 1.35) : lerp(7, -14, pow(fl / .28, 1.3))) : mid, r = fl > 0 ? lerp(.5, 8.6, smooth(0, .3, fl)) : .13 * s + .42 * smooth(2.9, 3.8, u) + .02 * sin(t * 60); purple.set(p, r, '#cfa6ff', '#7a1bff', t, 1.25, 9); fxl('#a44bff', fl > 0 ? V(0, 4, max(-30, p.z)) : mid, fl > 0 ? 20 * exp(-fl * 1.6) : 7 * s); const C0 = p.clone(); bolt.material.color.setRGB(1.2, .5, 1.9); bolt.set(t, cam.position, (n, q) => { if (fl > 0) { const f = q() * 6.283, z = lerp(5, max(-60, C0.z), q()); return fl < 1.2 ? [V(cos(f) * 8, 5 + sin(f) * 8, z), V(cos(f + 1) * 11, max(.1, 5 + sin(f + .8) * 10), z - 6 - 8 * q())] : null; } if (n > 5) return null; return [C0, V(C0.x + (q() - .5) * 3 * s, C0.y + (q() - .5) * 2.6 * s, C0.z - q() * 2)]; }, fl > 0 ? .07 : .011); }
      if (u > 3.9) rub.place(r => { const a = u - 3.95 - r[0] * .3; if (a < 0) return null; const s = r[1] < .5 ? -1 : 1, d = 8.6 + (6 + 9 * r[2]) * (1 - exp(-a * 1.3)); return [s * d, max(.04, 8 * r[3] * a - 4.6 * a * a), 6 - 60 * r[4], .06 + .3 * r[5] * r[5], a * 5]; });
    }
    if (ch === 8 && !dual && !dawn) { const u = t - S[8] - 2.45; if (u > 0) { const r = 26 * E.i(clamp(u / .95)) + 2.2 * smooth(0, .15, u); dA.set(V(-3.2 - r * .55, 1, 4 - r * .35), r, t, .5); dB.set(V(3.2 + r * .55, 1, 4 - r * .35), r, t, .5); } }
    /* flashes, shake, focus */
    let sh = 0, fl = 0, lines = 0, rad = 0, imp = 0, impF = 0, ab = .0025; const near = V(0, 0, 0); let hitP = null;
    for (const h of HITS) { const a = t - h[0]; if (a < 0 || a > 1.6) continue; near.set(h[1], h[2], h[3]); const d = near.distanceTo(cam.position), w = h[4] * clamp(9 / (d + 4), .25, 1.4); sh += w * .055 * exp(-a * 6.5); fl += w * .05 * exp(-a * 22); rad = max(rad, w * .055 * exp(-a * 11)); ab += w * .0035 * exp(-a * 9); if (a < .6) hitP = near.clone(); if (a < .5 && !fx) fxl(h[5], near, 11 * h[4] * exp(-a * 9)); }
    for (const [a0, f] of [[at3 + 2.38, 0], [at3 + 5.27, 1], [at3 + 9.0, 0], [S[5] + 7.75, 1], [S[6] + 5.45, 0], [S[7] + 3.86, 1], [S[4] + 3.5, 0]]) { const a = t - a0; if (a >= 0 && a < .11) { imp = 1; impF = a < .055 ? f : 1 - f; } }
    const ln = [[S[2] + .7, S[2] + 1.72], [at3 + .15, at3 + .45], [at3 + 2.38, at3 + 2.9], [at3 + 4, at3 + 4.4], [at3 + 5.27, at3 + 5.75], [at3 + 6.63, at3 + 6.98], [at3 + 8.75, at3 + 9.3], [S[5] + 7.55, S[5] + 8.5], [S[6] + 5.4, S[6] + 6.2], [S[7] + 3.86, S[7] + 5]]; for (const [a, b] of ln) if (t > a && t < b) lines = .55 * smooth(a, a + .08, t) * smooth(b, b - .2, t);
    if (ch === 7 && t > S[7] + 2.6 && t < S[7] + 5.2) { sh += .012 * smooth(2.6, 3.8, t - S[7]) + .05 * pulse(t, S[7] + 3.9, .05, .8); fl += .7 * pulse(t, S[7] + 3.88, .02, .05); rad = max(rad, .05 * pulse(t, S[7] + 3.9, .05, .5)); }
    if (ch === 4 && t > S[4] + 3.6) sh += .02 * smooth(3.6, 4.6, t - S[4]) * smooth(7, 5.6, t - S[4]); if (ch === 5 && t > S[5] + 1.7 && t < S[5] + 4.4) sh += .012;
    if (dual) sh += .006 + .014 * smooth(9, 11.5, t - S[8]);
    if (calm) { sh *= .15; imp = 0; fl *= .3; rad *= .3; lines *= .4; ab = .0015; }
    const hx = (f, p) => sin(t * f + p) * .6 + sin(t * f * 1.73 + p * 2) * .4, hand = calm ? 0 : .006;
    const shakeCam = q => { const d = Math.hypot(q[0] - q[3], q[1] - q[4], q[2] - q[5]), a = sh * d * .22 + hand * d * .16, o = q.slice(); o[3] += a * hx(sh > .01 ? 47 : 1.3, 1); o[4] += a * hx(sh > .01 ? 53 : 1.1, 4); o[5] += a * hx(41, 2) * .5; return o; };
    if (fx) { L.uFxC.value.copy(fx[0]); L.uFxP.value.copy(fx[1]); cp.flash = [fx[0].r * 1.6, fx[0].g * 1.6, fx[0].b * 1.6]; cp.flashPos = fx[1].toArray(); rub.light(fx[0], fx[1]); } else rub.light('#000', v1.set(0, 0, 0));
    /* eyes catch light in the close-ups */
    const eyeG = ch === 1 && t < S[1] + 2.6 ? smooth(1.2, 2.2, t - S[1]) : t > S[8] + .4 && t < S[8] + 1.35 ? 1 : 0; G.faceMat.uniforms.uGlow.value = .3 + eyeG * .7; K.faceMat.uniforms.uGlow.value = 0;
    G.aura('#3f9dff', ch === 7 && t < S[7] + 4.4 ? .35 : ch === 8 && !dawn ? .3 : infK * .22); K.aura('#ff2a3a', ch === 8 && !dawn ? .12 : ch === 4 && t < S[4] + 4 ? .16 : 0);
    [[G, g], [K, k]].forEach(([F, a], n) => { blob[n].visible = !dual && F.root.visible; blob[n].position.set(a.pos[0], .03, a.pos[2]); const s = 1.35 - min(.8, a.pos[1] * .2); blob[n].scale.set(s * 1.2, 1, s); blob[n].material.uniforms.k.value = .62 * exp(-a.pos[1] * .5); }); blob[2].visible = !dual && gOn; blob[2].position.set(M.root.position.x, .035, M.root.position.z); blob[2].scale.set(6, 1, 5); blob[2].material.uniforms.k.value = .6 * smooth(-3, 0, M.root.position.y);
    /* render */
    R.info.reset(); O.uC.value.set(.5, .5); let split = 0; if (imp) city.group.visible = false;
    if (dual) {
      const u = t - S[8] - 3.4; city.group.visible = city.lights.visible = fxCity.visible = false; scene.fog = null; L.uFogD.value = 0; const vis = (a) => { voidW.visible = a; shrW.visible = fxShr.visible = !a; G.root.visible = a; K.root.visible = !a; };
      voidW.uniforms.uT.value = shrW.uniforms.uT.value = t; const full = u < 1.9 ? 1 : u < 3.8 ? 0 : -1; const off = full < 0 ? .235 : 0, shiftCam = s => { cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] = s; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); };
      const wob = full < 0 ? .5 + .012 * sin(t * 7) + .05 * smooth(3.8, 4.3, u) * sin(u * 1.9) * smooth(3.8, 6, u) : 0; split = full === 1 ? 2 : full === 0 ? -1 : wob;
      if (full !== 0) { vis(true); L.uKey.value.set(-.3, .5, .8).normalize(); L.uKeyC.value.setRGB(.8, 1.0, 1.5); L.uAmb.value.setRGB(.3, .42, 1.0); L.uRimL.value.setRGB(1, 1.9, 3.4); L.uRimR.value.setRGB(1, 1.9, 3.4); setCam(shakeCam(voidCam(t))); shiftCam(off * 2); R.setRenderTarget(post.A); R.clear(); R.render(scene, cam); }
      if (full !== 1) { vis(false); L.uKey.value.set(.4, .5, .7).normalize(); L.uKeyC.value.setRGB(.72, .52, .46); L.uAmb.value.setRGB(.42, .13, .2); L.uRimL.value.setRGB(1.9, .34, .1); L.uRimR.value.setRGB(1.9, .34, .1); setCam(shakeCam(shrineCam(t))); shiftCam(-off * 2); R.setRenderTarget(post.B); R.clear(); R.render(scene, cam); }
      if (split > 1) { split = 2; } fl += pulse(t, S[8] + 3.4, .01, .16) * .9 + pulse(t, S[8] + 5.3, .01, .12) * .7 + pulse(t, S[8] + 7.2, .01, .1) * .5; rad = max(rad, .1 * pulse(t, S[8] + 3.4, .02, .3)); lines = max(lines, .4 * smooth(9, 11.5, t - S[8]));
    } else {
      city.group.visible = fxCity.visible = !imp; city.lights.visible = true; voidW.visible = shrW.visible = fxShr.visible = false;
      const roll = { 5: -.05, 12: .1, 13: -.08, 15: .12, 21: -.09, 30: .07 }[si] || 0; eyeP.set(c[0], c[1], c[2]); setCam(shakeCam(idle ? (cam.aspect > 1.1 ? [.1, .62, 5.6, .52, 1.42, 0, 34] : [.9, .7, 6.4, 1.85, 1.02, 0, 32]) : c), roll);
      city.update(t, cam, cp); const fc = city.fogColor(cp); L.uFogC.value.copy(fc); city.reflect(R, scene, cam);
      const kd = v1.set(.55, .62, .62).applyQuaternion(cam.quaternion); L.uKey.value.set(kd.x, max(kd.y, .35), kd.z).normalize(); if (imp) { L.uKeyC.value.setRGB(1.6, 1.6, 1.6); L.uAmb.value.setRGB(.03, .03, .03); L.uFogD.value = 0; L.uFxC.value.setRGB(0, 0, 0); } if (hitP) { hitP.project(cam); if (abs(hitP.x) < 1.2 && abs(hitP.y) < 1.2) O.uC.value.set(hitP.x * .5 + .5, hitP.y * .5 + .5); }
      R.setRenderTarget(post.A); R.clear(); R.render(scene, cam);
    }
    /* finish */
    const shat = t - S[8] - 11.0; O.uGlass.value = dual && shat > 0 ? smooth(0, .6, shat) * .9 : 0; if (dual) fl += smooth(11.25, 11.6, t - S[8]); if (dawn && t < S[9]) fl += exp(-(t - S[8] - 11.62) * 2.2);
    let fade = 1; if (!idle) fade = smooth(0, .9, t) * (t > S[9] + 9 ? lerp(1, .0, smooth(9.2, 10, t - S[9])) : 1);  
    O.uFlash.value = min(calm ? .35 : 1, fl); O.uFlashC.value.set(dawn || t > S[8] + 11 ? '#fff4ea' : ch === 7 ? '#efdcff' : '#ffffff'); O.uFade.value = fade; O.uRad.value = rad; O.uAb.value = ab; O.uLines.value = lines; O.uLineC.value.set(ch === 7 ? '#e3c4ff' : ch === 8 ? '#ffffff' : '#eaf2ff'); O.uImp.value = imp; O.uImpF.value = impF; O.uBar.value = 0; O.uTint.value.setRGB(1, 1, 1); O.uExp.value = 1; O.uSat.value = frozen ? .82 : 1.12; O.uBloom.value = imp ? 0 : calm ? .3 : dual ? .4 : dawn ? .5 : .7; if (imp) O.uRad.value = O.uAb.value = O.uLines.value = 0; if (dawn) O.uExp.value = 1.75;
    post.render(split, t);
  }

  // Compile every material and upload every mesh now, so nothing hitches the first time it is hit.
  { const was = []; scene.traverse(o => { was.push([o, o.visible]); o.visible = true; }); setCam([0, 2, 12, 0, 2, 0, 50]); R.setRenderTarget(post.A); R.render(scene, cam); R.setRenderTarget(null); for (const [o, v] of was) o.visible = v; }
  let last = 0, ms = 16, tuned = 0, prev = 0; root.classList.add('ready');
  const p = createPlayer({
    root, chapters, toggles: [{ id: 'snd', label: 'Sound', on: true }], onSeek: t => { last = t; }, unlock() { if (!ac) audio(); if (ac.state === 'suspended') ac.resume(); voice.unlock(); },
    onFrame(t, dt, wall, s) {
      const now = performance.now(), d = now - prev; prev = now; if (d > 0 && d < 200) ms = lerp(ms, d, .06); if (now - tuned > 1500) { tuned = now; if (ms > 23 && Q > .5) { Q *= .85; size(); } }
      const idle = !root.classList.contains('started'); draw(idle ? S[1] + 5.4 + sin(wall * .3) * .3 : t, wall, idle);
      const on = s.on('snd') && s.playing; voice.frame(t, s, s.on('snd')); if (ac) { const n = ac.currentTime, talk = voice.speaking(t), fz = t > S[2] + 1.72 && t < S[2] + 6.6; bus.gain.setTargetAtTime(talk ? .34 : .55, n, .1); wetG.gain.setTargetAtTime(on && !fz && t < S[8] + 2.4 && !(t > S[7] + 2.6 && t < S[7] + 5.6) ? .05 : 0, n, .08); drone.gain.setTargetAtTime(on ? (fz ? .15 : t > S[8] && t < S[9] - 2 ? 1 : t > S[9] - 2 ? .2 : .55) : 0, n, .15); }
      if (on && t > last && t - last < .5) for (const [a, f, k] of CUES) if (a > last && a <= t) FX[f](k); last = t;
    }
  }); window.__p = p; window.__r = R;
}
start().catch(e => { console.error(e); root.classList.add('failed'); });
