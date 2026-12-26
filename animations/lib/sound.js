// Sound shared by the animation pages. The narration is one recorded track laid
// out on the story clock, so t seconds of story is t seconds of file. The sea is
// synthesised here from the same wave solution that draws the picture.
const AC = window.AudioContext || window.webkitAudioContext;

// spans: [[start, end], ...] of speech, in story seconds; tol: how far the file
// may drift from the picture before it is pulled back (tight for scored hits)
export function narration(url, spans, tol = .3) {
  const el = new Audio(); el.preload = 'none'; el.preservesPitch = true; let asked = false, ready = false, retry = 0, sync = 0, lag = 0, tries = 0;
  // Fetched whole: a plain file server without range requests cannot seek.
  const load = () => { asked = true; fetch(url).then(r => { if (!r.ok) throw Error(r.status); return r.blob(); }).then(b => { el.src = URL.createObjectURL(b); ready = true; }).catch(e => console.warn('narration unavailable', e)); };
  if ('requestIdleCallback' in window) requestIdleCallback(load); else setTimeout(load, 1200);
  return {
    el,
    // call from the click itself, so that iOS allows later playback
    unlock() { if (!asked) load(); if (!ready && !el.src) el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; if (el.paused) el.play().catch(() => {}); },
    speaking: t => spans.some(([a, b]) => t > a - .25 && t < b + .1),
    frame(t, S, on) {
      if (!ready) return; const go = on && S.playing && t < S.total - .05;
      if (!go) { if (!el.paused) el.pause(); return; }
      if (el.playbackRate !== S.speed) el.playbackRate = S.speed;
      // A seek takes a moment to sound, so aim ahead by what the last one lost, and
      // give up after a few tries: a small constant offset is better than gaps.
      const off = t - el.currentTime, now = performance.now(), far = Math.abs(off) > .3;
      if (!el.seeking && (far || now > sync) && (far || Math.abs(off) > tol && !el.paused && tries < 4)) {
        if (far) tries = 0; else { tries++; lag = Math.max(0, Math.min(.25, lag + off / S.speed)); }
        el.currentTime = t + lag * S.speed; sync = now + 500;
      }
      if (el.paused && performance.now() > retry) { retry = performance.now() + 400; el.play().catch(() => {}); }
    }
  };
}

export function seaSound(world) {
  let ac, out, bed, bedF, surf, surfF, hiss, thud, thudF, wind, lap; const near = { v: 0 };
  function open() {
    ac = new AC(); const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; out = ac.createGain(); out.gain.value = 0; out.connect(comp).connect(ac.destination);
    // long pink-noise loops, different in each ear
    const n = ac.sampleRate * 11, buf = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let a = 0, b = 0, e = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; a = .997 * a + .03 * w; b = .963 * b + .08 * w; e = .57 * e + .3 * w; d[i] = (a * 1.6 + b + e * .5) * .5; } const f = ac.sampleRate >> 1; for (let i = 0; i < f; i++) { const u = i / f; d[i] = d[i] * Math.sqrt(u) + d[n - f + i] * Math.sqrt(1 - u); } }
    const layer = (type, freq, q, rate, at) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 10.5; s.playbackRate.value = rate; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(0, at); return [g, f]; };
    [bed, bedF] = layer('lowpass', 520, .2, .8, 0); [surf, surfF] = layer('lowpass', 900, .3, 1, 3); [hiss] = layer('highpass', 2600, .3, 1.1, 5); [thud, thudF] = layer('lowpass', 95, .8, .6, 1); [wind] = layer('bandpass', 340, .9, .7, 7); [lap] = layer('bandpass', 1250, 1.1, 1.25, 2);
  }
  const set = (p, v, k = .12) => p.setTargetAtTime(v, ac.currentTime, k);
  return {
    unlock() { if (!ac) open(); if (ac.state === 'suspended') ac.resume(); },
    // blocks: distance from the camera to the armour; strokes: 0..1 paddling effort; talk: narration speaking
    frame(t, wall, S, on, { blocks = 1e3, strokes = 0, talk = false, slam = 0 } = {}) {
      if (!ac) return; const go = on && S.playing; set(out.gain, go ? (talk ? .34 : .62) : 0, go ? .25 : .06); if (!go) return;
      const p = world.camera.position; let loud = 0, close = 0, w0 = 0;
      for (const [r, k] of [[4, 5], [22, 8], [60, 10], [120, 10]]) for (let i = 0; i < k; i++) {
        const a = i / k * 6.2832 + r, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, q = world.waveAt(x, z); if (!q || !(q.b > .05)) continue;
        const e = q.b * Math.min(1.4, q.H) * (q.tau < -.5 ? 0 : q.tau < .3 ? (q.tau + .5) / .8 : Math.exp(-(q.tau - .3) / 1.5)), d = Math.hypot(r, p.y); w0 = e / k / (1 + d / 26); loud += w0; if (r < 30) close += w0;
      }
      loud = Math.min(1.3, loud * 2.3); close = Math.min(1.2, close * 2.6); near.v = loud; const high = Math.min(1, p.y / 60), b = 1 / (1 + Math.max(0, blocks - 4) / 14);
      set(bed.gain, .5 + .15 * Math.sin(wall * .21)); set(bedF.frequency, 620 - 260 * high);
      set(surf.gain, .1 + 1.15 * loud); set(surfF.frequency, 420 + 2300 * close); set(hiss.gain, .02 + .34 * close * close + .05 * loud + .3 * slam);
      set(thud.gain, .25 * loud + 1.5 * b * loud + 2.6 * slam, slam > .3 ? .03 : .12); set(wind.gain, .1 + .5 * high + .05 * Math.sin(wall * .37 + Math.sin(wall * .13) * 2));
      const s = Math.pow(Math.max(0, Math.sin(strokes * 6.2832)), 3); set(lap.gain, strokes ? .3 * s : .03, .03);
    }
  };
}
