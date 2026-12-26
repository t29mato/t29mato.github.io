// Transport shared by the animation pages. The page owns the picture; this owns
// time. Every picture is a pure function of story time, so scrubbing is exact.
const I = {
  play: '<svg viewBox="0 0 20 20"><path d="M5 3l12 7-12 7z"/></svg>',
  pause: '<svg viewBox="0 0 20 20"><path d="M4 3h4v14H4zM12 3h4v14h-4z"/></svg>',
  prev: '<svg viewBox="0 0 20 20"><path d="M4 3h3v14H4zM17 3v14L7 10z"/></svg>',
  next: '<svg viewBox="0 0 20 20"><path d="M13 3h3v14h-3zM3 3v14l10-7z"/></svg>',
  full: '<svg viewBox="0 0 20 20"><path d="M3 3h6v2H5v4H3zM11 3h6v6h-2V5h-4zM3 11h2v4h4v2H3zM15 11h2v6h-6v-2h4z"/></svg>'
};
export function createPlayer({ root, chapters, toggles = [], onFrame, onSeek, onPlay, unlock }) {
  const $ = s => root.querySelector(s);
  const starts = []; let total = 0;
  for (const c of chapters) { starts.push(total); total += c.d; }
  const at = t => { let i = chapters.length - 1; while (i > 0 && t < starts[i]) i--; return i; };
  const bar = document.createElement('div'); bar.className = 'bar';
  bar.innerHTML = `<div class="grp"><button id="pPrev" aria-label="Previous scene">${I.prev}</button><button id="pPlay" aria-label="Play">${I.play}</button><button id="pNext" aria-label="Next scene">${I.next}</button></div>
  <div class="track" id="pTrack" role="slider" tabindex="0" aria-label="Timeline" aria-valuemin="0" aria-valuemax="${Math.round(total)}">${chapters.map(c => `<i style="flex:${c.d}" title="${c.title}"></i>`).join('')}</div>
  <div class="grp"><button id="pSpeed" aria-label="Playback speed">1×</button>${toggles.map(g => `<label for="tg-${g.id}"><input type="checkbox" id="tg-${g.id}" ${g.on ? 'checked' : ''}>${g.label}</label>`).join('')}<button id="pFull" aria-label="Full screen">${I.full}</button></div>`;
  root.append(bar);
  const track = $('#pTrack'), segs = [...track.children], cap = $('.cap'), clock = $('.meta strong'), playBtn = $('#pPlay');
  // On a phone the caption sits under the picture instead of over it.
  const narrow = matchMedia('(max-width:760px)'), stage = $('.stage'), seat = () => narrow.matches ? stage.after(cap) : stage.append(cap);
  narrow.addEventListener('change', seat); seat();
  const S = { t: 0, playing: false, speed: 1, total, starts, at };
  const q = new URLSearchParams(location.search);
  let last = -1, prev = 0, wall = 0, visible = true;
  function ui() {
    const i = at(S.t);
    segs.forEach((s, n) => s.style.setProperty('--p', Math.max(0, Math.min(1, (S.t - starts[n]) / chapters[n].d)).toFixed(4)));
    track.setAttribute('aria-valuenow', Math.round(S.t));
    if (i !== last) {
      last = i; const c = chapters[i];
      cap.firstElementChild.textContent = c.title; cap.lastElementChild.textContent = c.text;
      if (clock && c.clock) clock.textContent = c.clock;
      track.setAttribute('aria-valuetext', c.title);
    }
  }
  function frame(now) {
    const dt = Math.min(.05, (now - prev) / 1000 || 0); prev = now;
    if (visible) {
      wall += dt;
      if (S.playing) { S.t += dt * S.speed; if (S.t >= total) { S.t = total; set(false); } }
      ui(); onFrame(S.t, dt, wall, S);
    }
    requestAnimationFrame(frame);
  }
  function set(p) {
    if (p && S.t >= total) seek(0);
    S.playing = p; playBtn.innerHTML = p ? I.pause : I.play; playBtn.setAttribute('aria-label', p ? 'Pause' : 'Play');
    if (p) { root.classList.add('started'); unlock && S.on('snd') && unlock(); }
    onPlay && onPlay(p, S);
  }
  function seek(t) { S.t = Math.max(0, Math.min(total, t)); root.classList.add('started'); last = -1; ui(); onSeek && onSeek(S.t); }
  playBtn.onclick = () => set(!S.playing);
  $('.go').onclick = () => { set(true); playBtn.focus({ preventScroll: true }); };
  $('#pPrev').onclick = () => { const i = at(S.t); seek(S.t - starts[i] < 1 && i ? starts[i - 1] : starts[i]); };
  $('#pNext').onclick = () => { const i = at(S.t); seek(i < chapters.length - 1 ? starts[i + 1] : total); };
  $('#pSpeed').onclick = e => { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? .5 : 1; e.currentTarget.textContent = (S.speed === .5 ? '½' : S.speed) + '×'; };
  const full = $('#pFull');
  if (!root.requestFullscreen) full.remove(); else full.onclick = () => document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
  // Segments carry small gaps, so map through the segment under the pointer.
  const pick = x => {
    for (let n = 0; n < segs.length; n++) { const r = segs[n].getBoundingClientRect(); if (x <= r.right + 2 || n === segs.length - 1) return seek(starts[n] + chapters[n].d * Math.max(0, Math.min(1, (x - r.left) / r.width))); }
  };
  track.onpointerdown = e => { track.setPointerCapture(e.pointerId); pick(e.clientX); };
  track.onpointermove = e => { if (e.buttons) pick(e.clientX); };
  addEventListener('keydown', e => {
    if (e.target.matches('input') || e.metaKey || e.ctrlKey || e.altKey) return;
    const r = root.getBoundingClientRect(); if (r.bottom < 80) return;
    if (e.code === 'Space' && !e.target.matches('button,a')) { e.preventDefault(); set(!S.playing); }
    if (e.code === 'ArrowRight') { e.preventDefault(); seek(S.t + 3); }
    if (e.code === 'ArrowLeft') { e.preventDefault(); seek(S.t - 3); }
  });
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(root);
  S.on = id => { const e = root.querySelector('#tg-' + id); return !e || e.checked; };
  bar.addEventListener('change', () => { if (unlock && S.playing && S.on('snd')) unlock(); });
  S.seek = seek; S.set = set;
  if (q.has('t')) seek(+q.get('t'));
  requestAnimationFrame(frame);
  return S;
}
