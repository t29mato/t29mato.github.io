"""Compose and render animations/gojo-vs-sukuna/score.mp3: music and effects on one
track, laid out on story time. An original piece in D minor.

  python -I _scripts/gojo/score.py <samples> <out.wav|out.mp3> [from to]

<samples> is a checkout of VSCO 2 Community Edition (CC0-1.0,
github.com/sgossner/VSCO-2-CE). It supplies the strings, brass, piano, harp and
percussion; guitars, choir, drums, synths and every effect are synthesised here.
Needs numpy, scipy, soundfile and ffmpeg. The times below are the ones in
scene.js (HITS, SL, SHL): move a hit there and it has to move here too.
"""
import sys, re, glob, os, subprocess, functools
import numpy as np, soundfile as sf
from scipy.signal import lfilter, butter, sosfilt, sosfiltfilt, fftconvolve, resample_poly
from scipy.ndimage import map_coordinates, minimum_filter1d, uniform_filter1d

LIB, OUT = sys.argv[1], sys.argv[2]
SR, LEN = 44100, 92.0
N = int(SR * LEN); PAD = SR * 8
R = np.random.default_rng(20)
# narration: from, to, how far the music steps back (dB)
SPEECH = [(1.6, 4.0, 6), (8.6, 11.6, 6), (16.3, 18.6, 7), (22.5, 24.5, 11), (33.1, 35.2, 6), (42.6, 47.2, 10), (53.0, 56.0, 11), (59.15, 62.65, 11), (68.9, 72.5, 9), (83.2, 85.9, 6)]
BUS = {}

# ---------- plumbing
def db(x): return 10 ** (x / 20)
def tt(d): return np.arange(int(d * SR)) / SR
def noise(d): return R.standard_normal(int(d * SR))
def filt(x, kind, f, order=2):
    f = np.clip(np.array(f, float), 15, SR / 2 - 200)
    return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x, axis=0)
def lp(x, f, o=2): return filt(x, 'low', f, o)
def hp(x, f, o=2): return filt(x, 'high', f, o)
def bp(x, a, b, o=2): return filt(x, 'band', [a, b], o)
def peak(x, f, g, q=1.0):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / 2 / q; c = np.cos(w)
    b = np.array([1 + al * A, -2 * c, 1 - al * A]); a = np.array([1 + al / A, -2 * c, 1 - al / A])
    return lfilter(b / a[0], a / a[0], x, axis=0)
def shelf(x, f, g): return x + lp(x, f, 1) * (db(g) - 1)
def pan(x, p):
    if x.ndim == 2: return x * np.array([min(1, 1 - p), min(1, 1 + p)])
    a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
def fade(x, a=.003, b=.02):
    n = len(x); e = np.ones(n); i, j = min(n, max(1, int(a * SR))), min(n, max(1, int(b * SR)))
    e[:i] *= np.sin(np.linspace(0, np.pi / 2, i)) ** 2; e[n - j:] *= np.cos(np.linspace(0, np.pi / 2, j)) ** 2
    return x * (e[:, None] if x.ndim == 2 else e)
def put(bus, t, x, g=1.0, p=0.0):
    b = BUS.setdefault(bus, np.zeros((N + PAD, 2))); x = pan(x, p) * g; i = int(round(t * SR))
    if i < 0: x, i = x[-i:], 0
    x = x[:max(0, len(b) - i)]; b[i:i + len(x)] += x
def env(d, pts):  # [(t, level)] piecewise linear
    return np.interp(tt(d), [q[0] for q in pts], [q[1] for q in pts])
def sweepf(x, f0, f1, bw=.5, curve=1.0, seg=.01):  # band-pass whose centre glides
    n = len(x); y = np.zeros(n); h = int(seg * SR); w = np.hanning(2 * h); X = np.concatenate([np.zeros(h), x, np.zeros(2 * h)]); Y = np.zeros(len(X)); fr = np.fft.rfftfreq(2 * h, 1 / SR) + 1
    for i in range(0, n + h, h):
        c = f0 * (f1 / f0) ** (min(1, i / n) ** curve); H = np.exp(-(np.log2(fr / c) / bw) ** 2)
        Y[i:i + 2 * h] += np.fft.irfft(np.fft.rfft(X[i:i + 2 * h] * w) * H)
    return Y[h:h + n]
def glide(f):  # phase from a frequency curve
    return 2 * np.pi * np.cumsum(f) / SR
def saw(f, d, ph=0): # band-limited by summation up to 7 kHz
    t = tt(d); y = np.zeros(len(t)); fm = f if np.ndim(f) == 0 else np.max(f); phi = 2 * np.pi * f * t if np.ndim(f) == 0 else glide(f)
    for k in range(1, max(2, min(60, int(7000 / fm)))): y += np.sin(k * phi + ph * k) / k
    return y * .6
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
NN = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def m(s):  # 'Bb4' -> midi, C4 = 60
    return NN[s[0]] + {'#': 1, 'b': -1}.get(s[1], 0) + 12 * int(s[-1]) + 12

# ---------- sampled instruments
@functools.lru_cache(None)
def load(f):
    x, sr = sf.read(f); x = x if x.ndim == 2 else np.stack([x, x], 1)
    if sr != SR: x = resample_poly(x, SR, sr, axis=0)
    return x
class Inst:
    def __init__(s, d, off, pat=r'_([A-G]#?)(\d)', g=1.0, on=.1):
        s.z, s.on, s.g = {}, on, g
        for f in sorted(glob.glob(os.path.join(LIB, d, '*.wav'))):
            q = re.search(pat, os.path.basename(f)); v = re.search(r'_v(\d)', f)
            if not q: continue
            n = NN[q[1][0]] + ('#' in q[1]) + 12 * int(q[2]) + off
            v = int(v[1]) if v else {'pp': 1, 'p': 1, 'mp': 2, 'mf': 2, 'f': 3}.get((re.search(r'_(pp|p|mp|mf|f)[_.]', f) or [0, 'mf'])[1], 2)
            s.z.setdefault(n, {}).setdefault(v, []).append(f)
        s.c = 0
    @functools.lru_cache(None)
    def take(s, f):  # trimmed to the onset and brought to one loudness
        x = load(f); a = np.abs(x).max(1); i = max(0, int(np.argmax(a > a.max() * s.on)) - 60); x = x[i:]
        w = uniform_filter1d((x ** 2).mean(1), int(.12 * SR)); return x * .1 / np.sqrt(w[:SR].max() + 1e-12)
    def play(s, bus, t, n, d, v=.8, p=0.0, a=.004, r=.18, cr=None, loose=.006):
        n = m(n) if isinstance(n, str) else n
        z = min(s.z, key=lambda k: abs(k - n) + (.1 if k > n else 0)); L = sorted(s.z[z]); fs = s.z[z][L[min(len(L) - 1, int(v * len(L)))]]
        s.c += 1; x = s.take(fs[s.c % len(fs)]); k = 2 ** ((n - z) / 12) * 2 ** (R.normal(0, .02) / 12); L = int(min((d + r) * SR, (len(x) - 4) / k)); 
        y = np.stack([map_coordinates(x[:int(L * k) + 4, c], [np.arange(L) * k], order=3, mode='nearest') for c in (0, 1)], 1)
        if cr: y *= np.linspace(cr[0], cr[1], L)[:, None] ** 1.5
        put(bus, max(0, t + R.normal(0, loose)), fade(y, a, r), s.g * (v ** 1.3) * R.uniform(.93, 1.05), p)
VSp, VSu, VTr = Inst('Strings/Violin Section/Spic', 24), Inst('Strings/Violin Section/susVib', 24, on=.25), Inst('Strings/Violin Section/Trem', 24)
ASp, ASu = Inst('Strings/Viola Section/spic', 24), Inst('Strings/Viola Section/susvib', 24, on=.25)
CSp, CSu, CTr = Inst('Strings/Cello Section/spic', 24), Inst('Strings/Cello Section/susvib', 24, on=.25), Inst('Strings/Cello Section/trem', 24)
BSp, BSu = Inst('Strings/Solo Contrabass/Spic', 24), Inst('Strings/Solo Contrabass/SusVib', 24)
HSu, HSt = Inst('Brass/F Horn/sus', 24), Inst('Brass/F Horn/stac', 24)
TSu, TSt = Inst('Brass/Tenor Trombone/sus', 24), Inst('Brass/Tenor Trombone/stac', 24)
PSu, PSt = Inst('Brass/Trumpet/sus', 24), Inst('Brass/Trumpet/stac', 24)
USu, USt = Inst('Brass/Tuba/sus', 24), Inst('Brass/Tuba/stac', 24)
PNO, HRP, GLK = Inst('Keys/Upright Nr1', 12), Inst('Strings/Harp', 12), Inst('Percussion/Glock', 24)
def hit(bus, name, t, g=1.0, p=0.0, k=1.0, d=None, a=.001):  # one percussion sample, k = playback speed
    x = load(os.path.join(LIB, name)); e = np.abs(x).max(1); x = x[max(0, int(np.argmax(e > e.max() * .15)) - 40):]; L = int((len(x) - 4) / k); L = min(L, int(d * SR)) if d else L
    y = np.stack([map_coordinates(x[:, c], [np.arange(L) * k], order=1) for c in (0, 1)], 1) / (np.abs(x).max() + 1e-9)
    put(bus, t, fade(y, a, .05 if not d else min(.3, d / 3)), g, p)
V1 = 'VSCO 1 Percussion/'

# ---------- synthesised players
def kick(t, g=1.0, long=False):
    d = .5 if long else .3; f = 47 + 150 * np.exp(-tt(d) / .022) + 60 * np.exp(-tt(d) / .005)
    x = np.sin(glide(f)) * np.exp(-tt(d) / (.16 if long else .1)); c = hp(noise(.02), 2500) * np.exp(-tt(.02) / .004); x = np.tanh(x * 2.4) * .8; x[:len(c)] += c * .3; put('drums', t, fade(x, .0005, .03), g)
SNS = [f'Percussion/Snare2-HitSN_v9_rr{i}_Sum.wav' for i in (1, 2)]
def snare(t, g=1.0):
    d = .32; body = (np.sin(glide(178 + 90 * np.exp(-tt(d) / .012))) * np.exp(-tt(d) / .06)) * .8; ns = bp(noise(d), 1400, 9500) * np.exp(-tt(d) / .085) * .42; x = np.tanh((body + ns) * 1.8) * .55
    put('drums', t, fade(x, .0005, .05), g); hit('drums', SNS[R.integers(2)], t, .5 * g, 0, 1.03)
def hat(t, g=1.0, o=False):
    d = .22 if o else .05; f = np.array([3170, 4210, 5330, 6870, 8110, 9470]) * R.uniform(.99, 1.01); x = sum(np.sign(np.sin(2 * np.pi * q * tt(d) + i)) for i, q in enumerate(f)) * .1 + noise(d) * .3
    put('drums', t, fade(hp(x, 7200) * np.exp(-tt(d) / (.08 if o else .016)), .0005, .01), g * .22, .35)
def tom(t, f, g=1.0, p=0.0):
    d = .5; x = np.sin(glide(f * (1 + .7 * np.exp(-tt(d) / .03)))) * np.exp(-tt(d) / .14) + lp(noise(d), 2400) * np.exp(-tt(d) / .012) * .5; put('drums', t, fade(np.tanh(x * 1.7), .0005, .05), g * .6, p)
def crash(t, g=1.0, p=.2): hit('cym', V1 + 'varMetal/Cymbals/clash/crash_hit_fff_loose.wav', t, g * .5, p); hit('cym', V1 + 'varMetal/Cymbals/susp/susp_hit_hardmall_fff.wav', t, g * .35, -p)
def taiko(t, g=1.0, p=0.0, k=.8):
    hit('taiko', V1 + f'drums/other/ethnic/giant/mallet/EthnicLargeMallet_hit_ff_{R.integers(1, 3)}.wav', t + R.normal(0, .004), g * .8, p, k); hit('taiko', V1 + 'drums/bass/bdrum_fff_1.wav', t, g * .55, -p, .95)
def stick(t, g=1.0, p=0.0): hit('taiko', V1 + f'drums/tenor/tenor_lower/tenor_fff_{R.integers(1, 5)}.wav', t + R.normal(0, .004), g * .5, p, .85)
def cymroll(t1, d, g=1.0):  # swell that ends on t1
    x = noise(d); x = bp(x, 3000, 13000) * .5 + sum(np.sin(2 * np.pi * f * tt(d) + f) for f in R.uniform(2500, 9000, 30)) * .03; e = (tt(d) / d) ** 3; put('cym', t1 - d, fade(np.stack([x, np.roll(x, 900)], 1) * e[:, None], .01, .012), g * .5)
def pluck(n, d, damp, seed):  # Karplus-Strong string with fractional tuning
    r = np.random.default_rng(seed); f = hz(n); P = SR / f - 1; k = int(P); fr = P - k; ex = r.uniform(-1, 1, k + 2); ex = lfilter([.6, .4], [1], ex); ex -= ex.mean(); q = int(k * .13); ex = ex - np.roll(ex, q) * .85
    x = np.zeros(int(d * SR)); x[:len(ex)] = ex[:len(x)]; g = .5 ** (1 / f / damp); lpk = .18; h = np.convolve([1 - fr, fr], [lpk, 1 - 2 * lpk, lpk]) * g; a = np.zeros(k + 4); a[0] = 1; a[k:k + 4] -= h; return lfilter([1], a, x)
def cab(x):  # speaker cabinet: no fizz, a push in the upper middle
    x = lp(hp(x, 95, 2), 4600, 4); x = peak(x, 2300, 5, .9); x = peak(x, 420, -4, .8); return peak(x, 125, 4, 1.1)
GT = {}
def chug(t, n, d, v=1.0, mute=True, notes=(0, 7, 12)):  # one take per side
    n = m(n) if isinstance(n, str) else n
    for sd, p in ((1, -.85), (2, .85)):
        key = (n, round(d, 3), mute, notes, sd, R.integers(3) if mute else 0)
        if key not in GT:
            L = d + .05; x = sum(pluck(n + i + (.03 if sd == 2 else -.02), L, .09 if mute else 2.6, sd * 1000 + n * 7 + i + 31 * key[5]) for i in notes) / len(notes); x = hp(x, 110 if mute else 85, 1)
            y = np.tanh(x * 26); y = np.tanh(cab(y) * 1.6 + .12) ; GT[key] = hp(fade(y, .0008, .035), 60)
        put('gtr', t + (.004 if sd == 2 else 0) + R.normal(0, .003), GT[key], v * .34, p)
VOW = {'ah': [(730, 1), (1150, .6), (2700, .28), (3400, .2)], 'oh': [(430, 1), (820, .5), (2600, .12), (3300, .08)], 'oo': [(330, 1), (700, .25), (2500, .05)]}
def choir(t, notes, d, v=.8, vow='ah', a=.25, r=.6, cr=None, g=1.0, voices=7):
    L = d + r; T = tt(L)
    for ni, n in enumerate(notes):
        n = m(n) if isinstance(n, str) else n; y = np.zeros((len(T), 2))
        for k in range(voices):
            vib = R.uniform(4.6, 5.9); dep = .22 * np.clip(T / .8, 0, 1); drift = np.interp(T, np.linspace(0, L, 6), R.normal(0, .07, 6)); f = hz(n + R.normal(0, .09) + dep * np.sin(2 * np.pi * vib * T + R.uniform(0, 6)) * .5 + drift - .35 * np.exp(-T / .07))
            x = saw(f, L, R.uniform(0, 6)); x = lp(x, 3800, 1); b = bp(noise(L), 1800, 6500) * .035; s = sum(bp(x + b, fr * R.uniform(.94, 1.06) * .91, fr * 1.1, 1) * gg for fr, gg in VOW[vow]); y += pan(np.roll(s, int(R.uniform(0, .025) * SR)), R.uniform(-.9, .9))
        e = np.clip(T / a, 0, 1) ** 1.3; y = y * e[:, None]
        if cr: y *= np.interp(T, [0, d], cr)[:, None] ** 1.4
        put('choir', t, fade(y, .01, r), .085 * v * g)
def pad(t, notes, d, v=.5, a=.6, r=1.0, bright=1800, bus='synth'):
    T = tt(d + r)
    for n in notes:
        n = m(n) if isinstance(n, str) else n; y = sum(pan(saw(hz(n + q), d + r, i * 1.7), p) for i, (q, p) in enumerate([(-.09, -.8), (.0, 0), (.1, .8)])); y = lp(y, bright, 2) * (np.clip(T / a, 0, 1) ** 1.5)[:, None]; put(bus, t, fade(y, .01, r), .07 * v)
def arp(t, n, v=.5, p=0.0, d=.35, bright=3400):
    n = m(n) if isinstance(n, str) else n; x = saw(hz(n), d) + saw(hz(n + .07), d, 1); T = tt(d); y = lp(x, 500, 2) * .5 + lp(x, bright, 2) * np.exp(-T / .06); put('arp', t, fade(y * np.exp(-T / .13), .001, .05), v * .16, p)
def bell(t, n, v=.5, p=0.0, d=3.0):
    n = m(n) if isinstance(n, str) else n; T = tt(d); f = hz(n); y = np.sin(2 * np.pi * f * T + 1.6 * np.exp(-T / .25) * np.sin(2 * np.pi * f * 3.51 * T)) * np.exp(-T / (d / 4)) + .3 * np.sin(2 * np.pi * f * 2.003 * T) * np.exp(-T / (d / 8)); put('bell', t, fade(y, .001, .2), v * .2, p)
def sub(t, n, d, v=.8, a=.01, r=.08):
    n = m(n) if isinstance(n, str) else n; T = tt(d + r); x = np.tanh(np.sin(2 * np.pi * hz(n) * T) * 1.5) + .12 * saw(hz(n), d + r); put('bass', t, fade(lp(x, 900), a, r), v * .3)
def growl(t, n, d, v=1.0):  # moving saw bass that sits under the guitars
    n = m(n) if isinstance(n, str) else n; T = tt(d); x = saw(hz(n), d) + saw(hz(n + .1), d, 2) + saw(hz(n - .1), d, 4); x = np.tanh(lp(x, 260) * 1.2 + bp(x, 500, 1500) * .5 * np.exp(-T / .2)); put('bass', t, fade(x, .003, .03), v * .22)
def riser(t0, t1, g=1.0, f0=250, f1=7000):
    d = t1 - t0; T = tt(d) / d; x = np.stack([sweepf(noise(d), f0, f1, .55), sweepf(noise(d), f0, f1, .55)], 1); s = saw(hz(38 + 24 * T ** 2), d) + saw(hz(38.15 + 24 * T ** 2), d, 2); s = sweepf(s, 200, 4200, 1.0); tr = 1 - .45 * T * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(5 + 13 * T) / SR))
    put('fx', t0, fade((x * 1.3 + s[:, None] * .5) * (T ** 2.2 * tr)[:, None], .02, .006), g * .5)
def braam(t, n='D2', d=2.2, g=1.0):
    n = m(n); T = tt(d); y = sum(pan(saw(hz(n + o + q), d, i), p) for o in (0, 7, 12, -12) for i, (q, p) in enumerate([(-.12, -.7), (.13, .7)])); e = np.exp(-T / (d * .38)); lo = lp(y, 380); hi = bp(y, 380, 2600) * np.exp(-T / (d * .16))[:, None]; put('braam', t, fade(np.tanh((lo + hi * 1.3) * .8 * e[:, None]), .012, .2), g * .4)
    for k, a in ((USu, 0), (TSu, 0), (TSu, 7), (TSu, 12), (HSu, 12)): k.play('brass', t, n + a, d * .7, .97 * min(1, g), R.uniform(-.4, .4), r=.4)

# ---------- effects
def boom(t, g=1.0, d=1.8, f=(120, 32), crunch=1.0, p=0.0):
    T = tt(d); s = np.sin(glide(f[1] + (f[0] - f[1]) * np.exp(-T / .07))) * np.exp(-T / (d * .3)); c = np.tanh(lp(noise(d), 1700) * 2.2) * np.exp(-T / .09) * .7 * crunch; h = bp(noise(d), 1800, 7000) * np.exp(-T / .035) * .45 * crunch; tail = np.stack([lp(noise(d), 420), lp(noise(d), 420)], 1) * (np.exp(-T / (d * .28)) * .9)[:, None]
    put('sfx', t, fade(np.tanh(s * 1.8 + c + h)[:, None] * .7 + tail * .8 * crunch, .0008, .3), g * .8, p)
def punch(t, g=1.0, p=0.0):
    d = .4; T = tt(d); x = np.sin(glide(62 + 210 * np.exp(-T / .018))) * np.exp(-T / .08) * 1.3 + bp(noise(d), 500, 3800) * np.exp(-T / .022) * 1.0 + hp(noise(d), 3500) * np.exp(-T / .008) * .8; put('sfx', t, fade(np.tanh(x * 2.6) * .8, .0004, .08), g * .8, p); hit('sfx', V1 + 'drums/bass/bdrum_muted_fff_1.wav', t, g * .5, p, 1.25)
def whoosh(t, d=.4, g=1.0, f=(500, 3200), p=(-.6, .6), at=.62, bw=.7):
    x = sweepf(noise(d), f[0], f[1], bw); T = tt(d) / d; e = np.where(T < at, (T / at) ** 2.2, (1 - (T - at) / (1 - at)) ** 1.6); q = np.linspace(p[0], p[1], len(x)); a = (q + 1) * np.pi / 4; put('sfx', t, fade(np.stack([x * np.cos(a), x * np.sin(a)], 1) * e[:, None], .003, .02), g * 1.5)
def slash(t, g=1.0, p=0.0, low=False):
    d = .5; T = tt(d); a = sweepf(noise(d), 9500, 1500, .5, .5) * np.exp(-T / .05) * 2.3; r = sum(np.sin(2 * np.pi * f * (1 + .012 * np.exp(-T / .05)) * T + f) * np.exp(-T / R.uniform(.05, .17)) for f in R.uniform(2600, 9200, 11)) * .085; x = a + r
    if low: x = x + np.sin(glide(55 + 260 * np.exp(-T / .03))) * np.exp(-T / .13) * .8
    put('sfx', t - .008, fade(np.tanh(x * 1.3), .001, .1), g * .55, p)
def rubble(t, d=2.0, g=1.0, dens=70, lo=250):
    n = int(d * dens); b = np.zeros((int((d + .3) * SR), 2))
    for _ in range(n):
        q = d * R.beta(1.05, 2.4); L = R.uniform(.012, .07); f = lo * 2 ** R.uniform(0, 3.6); x = bp(noise(L + .01), f * .7, min(12000, f * 1.6)) * np.exp(-tt(L + .01) / (L / 3)); i = int(q * SR); x = pan(x, R.uniform(-.9, .9)) * R.exponential(.5) * (1 - q / d) ** .7; b[i:i + len(x)] += x[:len(b) - i]
    put('sfx', t, fade(b, .001, .1), g * .8)
def clang(t, g=1.0, p=0.0, k=1.0):
    hit('sfx', 'Percussion/Anvil_Hit1_v3_Sum.wav', t, g * .5, p, k); T = tt(1.6); put('sfx', t, fade(sum(np.sin(2 * np.pi * f * k * T) * np.exp(-T / q) * a for f, q, a in [(523, .5, .5), (1187, .35, .4), (2093, .3, .35), (3411, .2, .25), (5120, .12, .2)]), .0005, .2), g * .28, p)
def glass(t, d=.9, g=1.0, n=130):
    b = np.zeros((int((d + .7) * SR), 2))
    for _ in range(n):
        q = d * R.beta(.8, 2.2); f = R.uniform(2200, 11500); L = R.uniform(.05, .4); T = tt(L); x = (np.sin(2 * np.pi * f * T) + .5 * np.sin(2 * np.pi * f * 1.53 * T)) * np.exp(-T / (L / 5)); i = int(q * SR); x = pan(x, R.uniform(-1, 1)) * R.uniform(.1, .6); b[i:i + len(x)] += x
    x = hp(noise(.25), 3000) * np.exp(-tt(.25) / .04); b[:len(x)] += pan(x, 0) * 1.6; put('sfx', t, fade(b, .0008, .2), g * .2)
def zap(t, d=.3, g=1.0, p=0.0):  # electric crackle
    x = np.zeros(int(d * SR)); 
    for _ in range(int(d * 90)): i = R.integers(0, max(1, len(x) - 900)); L = R.integers(60, 800); x[i:i + L] += hp(noise(1), 1800)[:L] * np.exp(-np.arange(L) / (L / 4)) * R.uniform(.2, 1)
    put('sfx', t, fade(x, .001, .05), g * .35, p)
def drone(t0, t1, n, g=1.0, a=1.0, r=1.0, lo=60, hi=500, bus='amb'):
    d = t1 - t0; T = tt(d); mod = .75 + .25 * np.sin(2 * np.pi * .23 * T); y = np.stack([saw(hz(n - .05), d), saw(hz(n + .06), d, 2)], 1) + np.stack([lp(noise(d), 300), lp(noise(d), 300)], 1) * .5; put(bus, t0, fade(bp(y, lo, hi) * mod[:, None], a, r), g * .3)
def rain(t0, t1, g=1.0, a=.02, r=.02):
    d = t1 - t0; x = np.stack([bp(noise(d), 900, 9000) for _ in 'ab'], 1) * .05 + np.stack([lp(noise(d), 500) for _ in 'ab'], 1) * .05
    for _ in range(int(d * 34)): i = R.integers(0, max(1, len(x) - 2000)); f = R.uniform(900, 4200); T = tt(.03); x[i:i + len(T)] += pan(np.sin(2 * np.pi * f * T * (1 + T * 6)) * np.exp(-T / .006), R.uniform(-1, 1)) * R.uniform(.01, .07)
    put('amb', t0, fade(x, a, r), g)
def wind(t0, t1, g=1.0, a=1.0, r=1.0, c=420):
    d = t1 - t0; T = tt(d); x = np.stack([sweepf(noise(d), c * .8, c * 1.3, .5), sweepf(noise(d), c * 1.2, c * .8, .5)], 1); e = .6 + .4 * np.sin(2 * np.pi * .17 * T + 1) * np.sin(2 * np.pi * .31 * T); put('amb', t0, fade(x * e[:, None], a, r), g * .35)

# ---------- writing helpers
CH = {'Dm': (50, [62, 65, 69]), 'Bb': (46, [62, 65, 70]), 'C': (48, [60, 64, 67]), 'Gm': (43, [62, 67, 70]), 'A': (45, [61, 64, 69]), 'F': (41, [60, 65, 69]), 'Eb': (39, [63, 67, 70]), 'Am': (45, [60, 64, 69])}
def tune(t, line, b, voices, v=.85, r=.12):  # line = [(note, beats)]
    for n, q in line:
        for inst, bus, o, g, p in voices: inst.play(bus, t, m(n) + o, q * b, min(1, v * g), p, a=.012, r=r)
        t += q * b
def runs(t, chord, beats, b, v=.8, div=4):  # driving spiccato figure
    root, tri = CH[chord]; hi = [tri[0] + 12, tri[1] + 12, tri[2] + 12]; fig = [0, 2, 1, 2, 0, 1, 2, 1]
    for i in range(int(beats * div)):
        q = t + i * b / div; ac = 1.0 if i % div == 0 else .72; VSp.play('str', q, hi[fig[i % 8]], .16, v * ac, -.35); ASp.play('str', q, tri[fig[i % 8]], .16, v * ac, .1)
        if i % 2 == 0: CSp.play('str', q, root + (12 if i % 4 else 0), .2, v * ac, .35); BSp.play('str', q, root - 12 if root - 12 >= 28 else root, .25, v * ac * .9, .3)
def block(t, chord, d, v=.8, r=.3, cr=None, high=True):  # sustained orchestra
    root, tri = CH[chord]
    for n, p in zip(tri, (-.3, 0, .3)): HSu.play('brass', t, n - 5 if n > 72 else n, d, v, p * .8, a=.02, r=r, cr=cr); ASu.play('str', t, n, d, v * .9, p, a=.03, r=r, cr=cr); VSu.play('str', t, n + 12, d, v * .8, p, a=.03, r=r, cr=cr) if high else 0
    for i, o in ((USu, 0), (TSu, 0), (TSu, 7)): i.play('brass', t, root + o, d, v * .9, .3, a=.015, r=r, cr=cr)
    CSu.play('str', t, root, d, v, .35, a=.03, r=r, cr=cr); BSu.play('str', t, root - 12 if root > 40 else root, d, v, .3, a=.03, r=r, cr=cr)
def stab(t, chord, v=1.0, d=.28):
    root, tri = CH[chord]
    for n in tri: PSt.play('brass', t, n + 12 if n < 70 else n, d, v, .25); HSt.play('brass', t, n, d, v, -.3); VSp.play('str', t, n + 12, .3, v, -.3)
    TSt.play('brass', t, root, d, v, .3); TSt.play('brass', t, root + 7, d, v, .1); USt.play('brass', t, root - 12, d, v, .2); CSp.play('str', t, root, .3, v, .3)

THEME = [('D5', 1.5), ('E5', .5), ('F5', 1), ('A5', 1), ('G5', 1.5), ('F5', .5), ('D5', 2), ('E5', 1.5), ('F5', .5), ('G5', 1), ('C6', 1), ('A5', 3), ('G5', .5), ('F5', .5), ('G5', 1), ('Bb5', 1), ('D6', 1), ('C6', 1), ('A5', 1), ('C#6', 1), ('E6', 2)]

def music():
    # 0-15.72  rain, a piano that will not settle, then the pulse
    rain(0, 15.72, .85, 1.2, .012); drone(0, 15.7, 38, .55, 3, .02); drone(6, 15.7, 26, .5, 4, .02, 25, 200)
    for t, n, v in [(.7, 'D3', .5), (.72, 'A3', .4), (2.5, 'A4', .5), (3.3, 'Bb4', .45), (4.6, 'A4', .5), (5.1, 'D5', .55), (5.75, 'E5', .5), (6.4, 'F5', .55), (7.0, 'D2', .7), (7.02, 'D3', .5), (8.0, 'A4', .4), (10.5, 'Bb2', .6), (10.52, 'Bb3', .45), (11.6, 'A4', .5), (12.1, 'Bb4', .5), (12.6, 'D5', .55), (13.1, 'E5', .6), (13.6, 'F5', .65)]: PNO.play('keys', t, n, 3.5, v, R.uniform(-.2, .2), r=1.2)
    for t, d, n in [(4.4, 2.8, 'D4'), (7.0, 3.6, 'F4'), (10.4, 2.4, 'F4'), (12.6, 3.1, 'G4')]: VSu.play('str', t, n, d, .3, -.3, a=.9, r=.5 if t < 12 else .02); CSu.play('str', t, m(n) - 24 + (3 if n == 'F4' else 0), d, .35, .3, a=.9, r=.5 if t < 12 else .02)
    b = .5
    for i in range(int((15.6 - 9.0) / (b / 2))):
        t = 9.0 + i * b / 2; k = (t - 9) / 6.6; CSp.play('str', t, 'D2' if t < 10.5 or t > 12.5 else 'Bb1', .2, .22 + .6 * k ** 1.5 * (1 if i % 4 == 0 else .75), .3)
        if t > 12: ASp.play('str', t, ['D4', 'A3', 'F4', 'A3'][i % 4], .18, .25 + .6 * (k - .45), -.1)
    for i in range(12): taiko(9.0 + i * .5, .12 + .035 * i, 0, .75)
    riser(12.6, 15.7, .75); cymroll(15.7, 1.8, .7); VTr.play('str', 13.6, 'A5', 2.05, .7, -.2, a=1.2, r=.01, cr=(.2, 1)); VTr.play('str', 13.6, 'Bb5', 2.05, .7, .2, a=1.2, r=.01, cr=(.1, 1))
    # 15.72-20.66  he stops before touching him: everything holds its breath
    for t, n, v in [(15.74, 'D6', .7), (16.6, 'A5', .4), (17.3, 'E6', .4), (18.1, 'F6', .45), (18.9, 'A6', .5), (19.5, 'D6', .45), (19.8, 'E6', .5), (20.1, 'F6', .5), (20.35, 'A6', .55)]: bell(t, n, v, R.uniform(-.7, .7)); GLK.play('bell', t, n, 1.5, v * .5, R.uniform(-.5, .5))
    choir(15.8, ['D5', 'A5', 'E5'], 4.6, .5, 'oo', 1.2, .2, (.5, 1)); pad(15.75, ['D4', 'A4', 'E5'], 4.7, .7, .8, .1, 2400); VSu.play('str', 15.9, 'D6', 4.6, .3, 0, a=1.5, r=.05); VSu.play('str', 16.4, 'A5', 4.1, .3, .2, a=1.5, r=.05); riser(19.0, 20.64, .7, 400, 9000); cymroll(20.65, 1.5, .8)
    # 20.66-22.42  fill
    b = .352; T = 20.66; stab(T, 'Dm'); crash(T); kick(T, 1, True); sub(T, 'D1', .5)
    for i in range(20):
        t = T + i * b / 4; 
        if i > 1: tom(t, [210, 170, 135, 105][i // 5], .5 + .025 * i, [-.5, -.2, .2, .5][i // 5]) if i % 5 != 2 else snare(t, .55 + .02 * i)
        VSp.play('str', t, [62, 64, 65, 67, 69, 70, 72, 74, 76, 77, 79, 81, 82, 84, 86, 84, 86, 88, 88, 88][i], .14, .55 + .02 * i, -.3); ASp.play('str', t, [50, 52, 53, 55, 57, 58, 60, 62, 64, 65, 67, 69, 70, 72, 74, 72, 74, 76, 76, 76][i], .14, .55 + .02 * i, .2)
    for i in range(5): chug(T + i * b, 'D2', b * .8, .8, i > 0); kick(T + i * b, .8)
    # 22.42-31.0  the fight, theme in full
    b = .3575; T = 22.42; prog = [('Dm', 4), ('Bb', 4), ('C', 4), ('Dm', 4), ('Gm', 2), ('Bb', 2), ('A', 4)]; drive(T, prog, b, .8); full = [(VSu, 'str', 0, 1, -.3), (VSu, 'str', -12, .8, -.1), (PSu, 'brass', 0, .84, .15), (HSu, 'brass', -12, 1, -.3)]; tune(T, THEME, b, full, .95)
    q = T
    for c, n in prog: block(q, c, n * b * .96, .62, .12); choir(q, [x for x in CH[c][1]], n * b, .75, 'ah', .06, .18); q += n * b
    stab(31.0, 'Dm'); braam(31.0, 'D2', 1.8, .8); crash(31.0, 1.1); kick(31.0, 1, True); chug(31.0, 'D2', 1.7, 1, False); riser(29.9, 30.98, .5)
    # 32-35.5  the cuts are quicker than the ear
    for n, p in (('D4', -.4), ('Eb4', .4), ('A3', 0)): VTr.play('str', 32.0, n, 3.3, .6, p, a=.8, r=.05, cr=(.35, 1)); CTr.play('str', 32.0, m(n) - 12, 3.3, .55, -p, a=.8, r=.05, cr=(.35, 1))
    drone(31.8, 35.48, 26, .8, 1, .02, 25, 260); [taiko(32 + i * .6, .3 + .06 * i) for i in range(6)]; riser(34.0, 35.46, .6, 300, 6000)
    # 35.5-41  the street comes down: half time, everyone low
    b = .34375; T = 35.5; braam(T, 'D2', 2.4); crash(T, 1.2); RIFF = [('D2', 1.5, 0), ('D2', .5, 1), ('Eb2', 1, 0), ('D2', .5, 1), ('D2', .5, 1), ('F2', 1.5, 0), ('E2', .5, 0), ('Eb2', 1, 0), ('D2', .5, 1), ('C2', .5, 0)]
    for k in (0, 8):
        t = T + k * b
        for n, q, mu in RIFF:
            chug(t, n, q * b * .97, 1, bool(mu)); growl(t, m(n) - 12, q * b * .95, 1); [i.play('brass', t, m(n) + o, q * b * .9, .95, p, r=.06) for i, o, p in ((TSu, 0, .3), (TSu, 7, -.2), (USu, 0, .1), (HSu, 12, -.3))]; CSp.play('str', t, n, .3, .95, .3); t += q * b
        for q in (0, 1.5, 4, 4.5, 5.5): kick(T + (k + q) * b, 1, True)
        for q in (2, 6): snare(T + (k + q) * b, 1); crash(T + (k + q) * b, .3)
        for q in range(8): hat(T + (k + q) * b, .9, q % 2 == 1)
        for q in (0, 3, 3.5, 4, 7, 7.5): taiko(T + (k + q) * b, .6, R.uniform(-.4, .4))
        choir(T + k * b, ['D3', 'A3', 'D4'], 4 * b, .9, 'oh', .04, .1); choir(T + (k + 4) * b, ['F3', 'C4', 'F4'], 2 * b, .9, 'oh', .04, .1); choir(T + (k + 6) * b, ['Eb3', 'Bb3', 'Eb4'], 2 * b, .95, 'oh', .04, .1)
        for i in range(32): VSp.play('str', T + (k + i / 4) * b, [86, 87, 86, 81][i % 4], .13, .5 if i % 4 else .75, -.4)
    # 41-48.75  something larger stands up
    b = (45.35 - 41) / 8; T = 41.0
    for i in range(8):
        t = T + i * b; v = .5 + .055 * i; clang(t + b / 2, .16 + .03 * i, .3, .5) if i % 2 else hit('cym', 'Percussion/gongHit_mf.wav', t, .35, -.3, .8, 1.5); n = ['D2', 'D2', 'Eb2', 'D2', 'F2', 'E2', 'Eb2', 'C#2'][i]; taiko(t, v * 1.1); stick(t + b * .5, v * .6, .5); stick(t + b * .75, v * .7, -.5); [x.play('brass', t, m(n) + o, b * .85, v, p, r=.1) for x, o, p in ((USu, 0, .1), (TSu, 0, .3), (TSu, 12, -.3))]; growl(t, m(n) - 12, b * .8, v); choir(t, [m(n) + 12, m(n) + 19, m(n) + 24], b * .7, v, 'oh', .05, .2); [CSp.play('str', t + j * b / 4, n, .25, v * (.9 if j == 0 else .6), .3) for j in range(4)]
    riser(43.4, 45.32, .5); VTr.play('str', 42.8, 'D5', 2.5, .7, -.3, a=1, r=.02, cr=(.2, 1)); VTr.play('str', 42.8, 'Eb5', 2.5, .7, .3, a=1, r=.02, cr=(.1, 1))
    braam(45.35, 'D2', 2.2); b = .567
    for i, n in enumerate(['D2', 'Eb2', 'E2', 'F2', 'F#2']):
        t = 45.35 + i * b; [taiko(t + j * b / 2, (.9, .5)[j], R.uniform(-.5, .5)) for j in (0, 1)]; [stick(t + j * b / 4, .35 + .08 * i, R.uniform(-.6, .6)) for j in range(4)]; block_low(t, n, b * .85, .7 + .06 * i); choir(t, [m(n) + 12, m(n) + 19, m(n) + 24, m(n) + 31], b * .8, .8 + .05 * i, 'ah', .04, .12); chug(t, n, b * .8, .75, i % 2 == 1)
    cymroll(48.16, 1.4, .8); choir(48.15, ['D5', 'Eb5'], .56, .6, 'ah', .3, .02)
    stab(48.75, 'Dm'); braam(48.75, 'C#2', 2.4, 1); crash(48.75, 1.2); kick(48.75, 1, True); choir(48.75, ['D3', 'A3', 'Eb4', 'A4'], 1.5, .9, 'ah', .02, 1.4)
    # 51-56.45  Blue gathers, Red answers
    b = 5.45 / 16; T = 51.0; pr = [('Bb', 4), ('C', 4), ('Dm', 4), ('A', 4)]; q = T
    for ci, (c, n) in enumerate(pr):
        root, tri = CH[c]; nt = [tri[0], tri[1], tri[2], tri[0] + 12, tri[2], tri[1], tri[2], tri[1] + 12]
        for i in range(n * 4): arp(q + i * b / 4, nt[i % 8] + 12, .55 + .1 * ci, [-.7, .7][i % 2], bright=2000 + 1300 * ci); (VSp if i % 2 else ASp).play('str', q + i * b / 4, nt[(i + 3) % 8] + (12 if i % 2 else 0), .14, .45 + .12 * ci, .3 if i % 2 else -.3)
        for i in range(n): kick(q + i * b, .62 + .1 * ci); sub(q + i * b, root - 12, b * .7, .7); hat(q + (i + .5) * b, .8, True)
        block(q, c, n * b * .98, .42 + .13 * ci, .1); choir(q, tri + [tri[0] + 12], n * b, .45 + .14 * ci, 'ah', .2, .15); tune(q, [[('D5', 3), ('F5', 1)], [('E5', 3), ('G5', 1)], [('A5', 3), ('F5', 1)], [('E5', 2), ('A5', 2)]][ci], b, [(HSu, 'brass', -12, 1, -.2), (VSu, 'str', 0, .9, -.3)], .6 + .1 * ci)
        if ci > 1: [snare(q + i * b / (2 if ci == 2 else 4), .3 + .04 * i + (.1 if ci == 3 else 0)) for i in range(n * (2 if ci == 2 else 4) - (2 if ci == 3 else 0))]
        q += n * b
    riser(54.0, 56.36, .9); cymroll(56.38, 1.9, 1)
    T = 56.45; b = .35; braam(T, 'D2', 2.0, 1.1); stab(T, 'Dm'); crash(T, 1.3); choir(T, ['D4', 'A4', 'D5', 'F5'], 1.6, 1, 'ah', .02, 1.0)
    for i, (n, q, mu) in enumerate([('D2', 1.5, 0), ('D2', .5, 1), ('F2', 1, 0), ('Eb2', 1, 0), ('D2', 2.6, 0)]): t = T + [0, 1.5, 2, 3, 4][i] * b; chug(t, n, q * b, 1, bool(mu)); growl(t, m(n) - 12, q * b * .9, 1); kick(t, 1, True); [x.play('brass', t, m(n) + o, q * b * .9, .95, .2, r=.1) for x, o in ((TSu, 0), (TSu, 12), (USu, 0))]
    snare(T + 2 * b, 1); snare(T + 4 * b, .9)
    # 59-62.8  blue and red become one thing
    for i, (c, top) in enumerate([('Bb', 'D5'), ('C', 'E5'), ('Dm', 'F5'), ('A', 'E5')]):
        t = 59.0 + i * .9; v = .4 + .16 * i; root, tri = CH[c]; block(t, c, .92, v, .12); choir(t, tri + [tri[0] + 12, tri[1] + 12], .92, v, 'ah', .12, .15); organ(t, [root - 12, root] + tri + [n + 12 for n in tri], .92, v); taiko(t, v); tune(t, [(top, 1)], .92, [(PSu, 'brass', 0, 1, .1), (VSu, 'str', 12, 1, -.2)], v)
        for j in range(8): HRP.play('keys', t + j * .1125, [tri[0], tri[1], tri[2], tri[0] + 12, tri[1] + 12, tri[2] + 12, tri[0] + 24, tri[1] + 24][j], .6, .5 + .1 * i, -.4 + .1 * j)
    riser(60.7, 62.72, 1, 200, 9000); cymroll(62.74, 1.8, 1); [snare(61.7 + j * .0563, .2 + .035 * j) for j in range(18)]
    # 62.9  the theme at half speed, over the empty line it leaves
    T = 62.9; b = .5125; crash(T, 1.4); braam(T, 'D2', 3, 1); big = [(VSu, 'str', 0, 1, -.35), (VSu, 'str', 12, .85, -.1), (PSu, 'brass', 0, .9, .15), (HSu, 'brass', -12, 1, -.3), (HSu, 'brass', 0, .8, -.1)]
    tune(T, THEME[:4], b, big, 1, .2); tune(T + 4 * b, [('G5', 1), ('F5', 1), ('D5', 2.2)], b, big, .82, .5)
    for c, q, n, v in [('Dm', 0, 4, .95), ('Bb', 4, 2, .8), ('C', 6, 1, .62), ('Dm', 7, 3, .45)]: root, tri = CH[c]; block(T + q * b, c, n * b, v, .3 if n < 3 else 1.2); choir(T + q * b, tri + [n2 + 12 for n2 in tri], n * b, v, 'ah', .05, .4); organ(T + q * b, [root - 12, root] + tri, n * b, v * .9); sub(T + q * b, root - 12, n * b * .9, .9 * v)
    for q, g in [(0, 1), (1.5, .6), (2, .9), (3, .7), (3.5, .7), (4, .9), (5.5, .5), (6, .7)]: taiko(T + q * b, g); kick(T + q * b, g, True)
    for q in (2, 6): snare(T + q * b, .9 if q < 3 else .6)
    # 68-71.4  hands
    for i in range(5): kick(68.0 + i * .62, .55, True); kick(68.18 + i * .62, .3)
    drone(67.2, 71.35, 26, .8, 1.5, .02, 25, 240)
    for t, c, v in ((68.5, ['D4', 'A4', 'E5'], .7), (69.35, ['Eb3', 'Bb3', 'A3'], .85)): choir(t, c, .75, v, 'ah' if v < .8 else 'oh', .04, .5); [HRP.play('keys', t + j * .03, m(n) + 12, 1.5, .8) for j, n in enumerate(c)]; taiko(t, v)
    VTr.play('str', 69.6, 'D6', 1.8, .7, -.2, a=.8, r=.02, cr=(.2, 1)); VTr.play('str', 69.6, 'A5', 1.8, .7, .2, a=.8, r=.02, cr=(.2, 1)); riser(70.5, 71.36, .7, 500, 9000); cymroll(71.38, .9, .7)
    # 71.4  the void: no floor to it
    choir(71.4, ['D5', 'A5', 'E5', 'C#5'], 1.85, .85, 'ah', .15, .3); pad(71.4, ['D4', 'A4', 'E5', 'F#5'], 1.85, 1.1, .1, .3, 5200); [arp(71.4 + i * .0594, [74, 81, 86, 88, 90, 93, 88, 86][i % 8] + (12 if i % 16 > 7 else 0), .6, np.sin(i), .3, 5200) for i in range(32)]; [bell(71.4 + i * .24, n, .6, np.cos(i * 2)) for i, n in enumerate(['D6', 'F#6', 'A6', 'E6', 'D7', 'A6', 'F#6', 'E6'])]; riser(72.5, 73.26, .5, 300, 5000)
    # 73.3  the shrine: all floor
    b = .475; braam(73.3, 'D2', 2, 1.05); crash(73.3)
    for i, n in enumerate(['D2', 'D2', 'Eb2', 'C#2']): t = 73.3 + i * b; taiko(t, 1); taiko(t + b * .75, .6, .4); chug(t, n, b * .95, 1, False); growl(t, m(n) - 12, b * .9, 1); block_low(t, n, b * .9, .95); choir(t, [m(n), m(n) + 7, m(n) + 12, m(n) + 13], b * .85, 1, 'oh', .03, .1); [stick(t + j * b / 4, .5, R.uniform(-.6, .6)) for j in range(4)]
    cymroll(75.18, .9, .9)
    # 75.2-79.62  both at once
    b = 4.42 / 12; T = 75.2; pr = [('Dm', 3), ('Bb', 3), ('Gm', 3), ('A', 3)]; drive(T, pr, b, 1.0, True); q = T
    for ci, (c, n) in enumerate(pr): root, tri = CH[c]; block(q, c, n * b * .97, .85, .1); choir(q, tri + [x + 12 for x in tri], n * b, 1, 'ah', .04, .12); organ(q, [root - 12, root] + tri, n * b * .97, .75); [arp(q + i * b / 4, [tri[0], tri[2], tri[1] + 12, tri[2]][i % 4] + 24, .5, [-.8, .8][i % 2]) for i in range(n * 4)]; q += n * b
    tune(T, [('D6', 1), ('E6', .5), ('F6', 1.5), ('D6', 1), ('F6', .5), ('Bb5', 1.5), ('G5', .5), ('Bb5', .5), ('D6', 1), ('G6', 1), ('E6', 1), ('A6', 2)], b, [(VSu, 'str', 0, 1, -.3), (VSu, 'str', -12, .9, -.1), (PSu, 'brass', -12, 1, .15), (HSu, 'brass', -24, 1, -.3)], 1)
    riser(77.6, 79.58, .9); crash(79.0, 1.2)
    # 79.62-92  morning
    T = tt(5); put('bass', 79.62, fade(np.sin(glide(37 + 20 * np.exp(-T / .2))) * np.exp(-T / 1.1), .001, 1), .55); put('synth', 79.65, fade(np.sin(2 * np.pi * 3730 * T) * np.exp(-T / 1.3), .05, 1), .012)
    for t, n, v in [(81.0, 'D4', .5), (81.75, 'E4', .45), (82.0, 'F4', .5), (82.5, 'A4', .55), (83.25, 'G4', .5), (84.0, 'F4', .45), (84.25, 'D4', .5), (85.75, 'E4', .45), (86.5, 'F4', .5), (86.75, 'G4', .5), (87.25, 'C5', .6), (88.0, 'A4', .6)]: PNO.play('keys', t, m(n) + 12, 3.2, v, .1, r=1.4)
    for t, ns in [(81.0, ['Bb2', 'F3', 'D4']), (83.25, ['F2', 'C3', 'A3']), (85.75, ['C3', 'G3', 'D4']), (88.0, ['D2', 'A2', 'E4', 'D5'])]: [PNO.play('keys', t + j * .02, n, 4.5, .42, -.1, r=1.6) for j, n in enumerate(ns)]; [(CSu if m(n) < 57 else ASu).play('str', t, n, 2.6 if t < 88 else 3.6, .4, .2 - .2 * j, a=.9, r=1.2) for j, n in enumerate(ns)]
    VSu.play('str', 83.3, 'A5', 2.5, .3, -.3, a=1, r=1); VSu.play('str', 85.8, 'G5', 2.3, .33, -.3, a=.9, r=1); VSu.play('str', 88.0, 'A5', 3.4, .36, -.3, a=1, r=1); VSu.play('str', 88.2, 'E5', 3.2, .3, .1, a=1, r=1); choir(88.0, ['D4', 'A4', 'E5'], 3.0, .3, 'oo', 1.2, 1); bell(88.05, 'D6', .3); bell(89.0, 'A6', .2, .4)
    wind(79.9, 92, .8, 2, 1.5, 520)
def block_low(t, n, d, v): [x.play('brass', t, m(n) + o, d, v, p, r=.08) for x, o, p in ((USu, 0, .1), (TSu, 0, .3), (TSu, 7, .1), (TSu, 12, -.2), (HSu, 12, -.4), (HSu, 19, -.3))]; CSu.play('str', t, n, d, v, .3, r=.08); BSu.play('str', t, m(n) - (12 if m(n) - 12 >= 28 else 0), d, v, .3, r=.08)
def organ(t, notes, d, v=.6):
    T = tt(d + .35)
    for n in notes: y = sum(a * np.sin(2 * np.pi * hz(n) * k * T + k) for k, a in ((.5, .5), (1, 1), (2, .7), (3, .4), (4, .45), (6, .2), (8, .25))) ; put('organ', t, fade(np.stack([y, np.roll(y, 300)], 1), .03, .3), v * .035)
def drive(T, prog, b, v, double=False):  # rhythm section for the two fights
    q = T; B = 0; tot = sum(n for _, n in prog)
    for c, n in prog:
        root = CH[c][0]; g = root - 12 if root >= 50 else root; runs(q, c, n, b, .72 * v + .12)
        for i in range(n * 4):
            t = q + i * b / 4; k = (B * 4 + i) % 16
            if k in (0, 6, 12): chug(t, g, b * (1.4 if k == 0 else .9), v, False); growl(t, g - 12 if g > 40 else g, b * .9, v)
            elif k not in (1, 2, 3, 4, 7, 8, 13, 14) or (double and k in (4, 8)): chug(t, g, b * .24, v * .9, True, (0, 7))
            if (double and i % 2 == 0) or k in (0, 3, 6, 10, 11): kick(t, .95 if k % 4 == 0 else .75)
            if k in (4, 12): snare(t, 1)
            if i % 2 == 0: hat(t, .8, k % 4 == 2)
            if k in (0, 6, 12, 14): taiko(t, .5 * v, R.uniform(-.5, .5))
        crash(q, .55); q += n * b; B += n
    for i in range(8): tom(q - b + i * b / 8, [200, 160, 125, 95][i // 2], .7, [-.5, -.2, .2, .5][i // 2])

def effects():
    boom(.15, .35, 3, crunch=.3); wind(0, 15.7, .5, 1, .02, 300)
    boom(7.0, .4, 2.5, crunch=.3)
    whoosh(14.55, 1.15, 1.3, (180, 2600), (-.9, .1), .93); boom(14.72, .55, 1, p=-.5); rubble(14.75, .7, .5)
    T = tt(1.4); put('sfx', 15.72, fade(np.sin(glide(90 - 45 * T / 1.4)) * np.exp(-T / .35) + sum(np.sin(2 * np.pi * f * T) * np.exp(-T / .5) * .12 for f in (1244, 1863, 2794, 4190)), .001, .2), .75)   # Infinity: soft, round, no crunch
    boom(20.66, 1.15, 2.2); whoosh(20.66, .8, 1.1, (2600, 300), (.1, .9), .12); rubble(20.75, 1.2, .8); rain(20.66, 35.5, .5, .3, .6); boom(21.42, .7, 1.2, p=.4); rubble(21.45, .9, .8)
    for t, d in ((22.05, .4), (23.42, .35), (24.1, .35), (25.5, .5), (26.95, .4), (28.2, .5), (30.35, .68)): whoosh(t, d, .9, (400, 3600), tuple(R.permutation([-.7, .7])), .85)
    for t, g, p in ((22.42, .8, 0), (23.72, .85, .1), (24.38, 1.1, .1), (27.27, 1, 0), (28.63, 1.15, .1)): punch(t, g, p)
    boom(24.95, .6, 1, p=.4); rubble(24.98, .8, .6); boom(26.38, .85, 1.4); rubble(26.4, 1.3, .9); boom(28.95, 1, 1.6); rubble(28.97, 1.5, 1.0); boom(31.0, 1.2, 2.4); punch(31.0, 1.1); zap(31.0, .6, .8); rubble(31.05, 1.6, .7)
    for i, t in enumerate((33.86, 33.94, 34.04, 34.6, 34.68, 34.8, 34.92, 35.05)): slash(t, .8, [-.6, .6, 0, -.3, .5, -.7, .2, .7][i])
    slash(35.5, 1.5, 0, True); slash(35.52, 1.1, -.5); boom(35.55, 1.1, 2.5); boom(35.6, .5, 1)
    for t in (36.4, 37.3, 38.5, 39.6): boom(t, .5, 1.8, p=R.uniform(-.6, .6)); rubble(t, 1.6, .8, 60, 180)
    rubble(35.6, 5.2, 1.0, 55, 120); drone(35.6, 41, 24, 1, .1, 1.5, 25, 180, 'sfx')
    drone(42.4, 45.3, 21, 1.1, 1.5, .1, 20, 220, 'sfx'); rubble(42.6, 2.6, .4, 30, 140)
    boom(45.35, 1.3, 3, (110, 27)); rubble(45.4, 2, 1, 80, 140); clang(46.7, 1, .2, .7); clang(47.2, 1.15, -.2, .62)
    for t in (46.72, 47.22): hit('sfx', 'Percussion/BrakeDrum1_Hammer_v3_Sum.wav', t, .5, 0, .6)
    whoosh(48.05, .72, 1.5, (120, 1700), (-.5, .2), .95); slash(48.75, 1.2, 0, True); clang(48.76, .9, 0, .5); boom(48.75, 1.4, 3, (130, 27)); rubble(48.8, 2.2, 1.1, 90, 140)
    d = 3.6; T = tt(d); put('sfx', 51.2, fade(np.stack([sweepf(noise(d), 1400, 220, .5, 1.3)] * 2, 1) * ((T / d) ** 1.2)[:, None] + (np.sin(glide(36.7 + 1.2 * np.sin(2 * np.pi * 7 * T))) * (T / d) * .3)[:, None], .1, .1), 1.0); rubble(51.6, 3.2, .7, 45, 200)
    d = 1.5; T = tt(d); put('sfx', 54.9, fade((saw(hz(33 + 24 * (T / d) ** 2), d) * .3 + bp(noise(d), 700, 5000) * .5) * (T / d) ** 1.8, .05, .004), .8); zap(55.2, 1.2, .7)
    boom(56.45, 1.6, 3.4, (170, 26)); whoosh(56.45, 1.3, 1.6, (3500, 160), (0, 0), .06, 1.1); punch(56.45, 1.2); rubble(56.6, 2.2, 1); boom(58.2, 1.05, 2, p=.2); rubble(58.2, 1.6, .9, 80, 140)
    d = 3.7; T = tt(d); w = T / d
    for f, p in ((55, -.7), (82.4, .7)): put('sfx', 59.0, fade((np.sin(glide(f * (1 + w ** 2) + 4 * np.sin(2 * np.pi * (3 + 9 * w) * T))) * .5 + bp(noise(d), 300, 2400) * .25) * w ** 1.4, .1, .01), .8, p)
    zap(60.7, 2.0, .7); boom(61.7, .5, 1, crunch=.4)
    slash(62.88, .6); boom(62.9, 1.7, 4.5, (190, 24)); d = 3.2; T = tt(d); y = np.stack([np.tanh(lp(noise(d), 900) * 2.4 + sweepf(noise(d), 5200, 260, 1.0) * 2), np.tanh(lp(noise(d), 900) * 2.4 + sweepf(noise(d), 5200, 260, 1.0) * 2)], 1) * (np.exp(-T / .8))[:, None]; put('sfx', 62.9, fade(y, .004, .5), .75); rubble(63.2, 3.2, 1, 70, 140); boom(64.0, .5, 1.1, p=.5); rubble(64.0, 1, .6); wind(64.5, 71.3, .8, 1, .05, 350)
    boom(68.5, .35, 1.2, crunch=.2); boom(69.35, .45, 1.2, crunch=.2); boom(70.45, 1.1, 2.4, (140, 26), .5); whoosh(70.45, .95, 1.4, (200, 5200), (-.3, .3), .96, 1)
    T = tt(1.9); put('sfx', 71.4, fade(np.sin(glide(28 + 60 * np.exp(-T / .25))) * np.exp(-T / .7), .002, .3), .9)
    boom(73.3, 1.3, 2.2, (120, 27)); r = np.random.default_rng(5)
    for i in range(44): t = 73.2 + i * .135 + r.uniform(0, .1); slash(t, .34 + .2 * r.random(), r.uniform(-.2, .9)) if t < 79.4 else 0
    boom(75.2, 1.2, 2); whoosh(74.8, .45, 1.2, (500, 5000), (-.8, .8), .93)
    glass(79.0, .5, 1.6, 150); boom(79.0, .8, 1.2); zap(79.0, .5, .6); glass(79.58, 1.6, 2.2, 260); boom(79.62, 1.3, 2.6, (150, 26)); whoosh(79.3, .34, 1.2, (400, 7000), (0, 0), .97, 1)
    rubble(80.2, 2.2, .35, 25, 300)

# ---------- rooms and the desk
def hall(t60, pre, dark, seed):
    r = np.random.default_rng(seed); L = int(t60 * 1.2 * SR); T = np.arange(L) / SR; out = np.zeros((L + int(pre * SR), 2)); bands = [(30, 250, 1.1), (250, 1000, 1), (1000, 3500, .8), (3500, 9000, .45 * dark)]
    for c in (0, 1):
        y = sum(sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), r.standard_normal(L)) * np.exp(-6.9 * T / (t60 * k)) for a, b, k in bands); y *= np.clip(T / .02, .2, 1)
        for _ in range(9): y[int(r.uniform(.004, .07) * SR)] += r.uniform(-1, 1) * 9
        out[int(pre * SR):, c] = y
    return out / np.sqrt((out ** 2).sum(0).mean())
def verb(x, ir): return np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1)
def comp(x, thr, ratio, a=.008, r=.14, knee=6, make=0):
    e = np.abs(x).max(1); h = 64; q = np.maximum.reduceat(e, np.arange(0, len(e), h)); L = 20 * np.log10(q + 1e-6); o = L - thr; gr = np.where(o < -knee / 2, 0, np.where(o > knee / 2, o, (o + knee / 2) ** 2 / 2 / knee)) * (1 - 1 / ratio); y = np.zeros(len(gr)); s = 0; ca, cr = np.exp(-h / SR / a), np.exp(-h / SR / r)
    for i, v in enumerate(gr): s = (ca if v > s else cr) * s + (1 - (ca if v > s else cr)) * v; y[i] = s
    g = np.interp(np.arange(len(x)), np.arange(len(y)) * h, y); return x * db(make - g)[:, None]
def limit(x, ceil=.89, look=.004, rel=.09):
    n = int(look * SR); e = np.abs(x).max(1); g = np.minimum(1, ceil / (e + 1e-9)); g = minimum_filter1d(g, 2 * n + 1); h = 32; q = g[::h]; y = np.empty(len(q)); s = 1.0; c = np.exp(-h / SR / rel)
    for i, v in enumerate(q): s = v if v < s else c * s + (1 - c) * v; y[i] = s
    g = np.minimum(np.interp(np.arange(len(x)), np.arange(len(y)) * h, y), g); g = uniform_filter1d(g, n); return np.clip(x * g[:, None], -ceil, ceil)

#        gain  hall  room   (dB, send, send)
DESK = dict(str=(6, .34, .1), brass=(3.5, .32, .1), keys=(4, .4, 0), bell=(0, .7, 0), choir=(6, .6, 0), organ=(-1, .4, 0), synth=(0, .3, 0), arp=(-2, .4, 0), bass=(-1, 0, 0), gtr=(-1, .03, .1), drums=(0, .05, .25), taiko=(0, .22, .15), cym=(-7, .15, .1), braam=(-1, .3, 0), fx=(-5, .2, 0), amb=(0, 0, 0), sfx=(0, .16, .12))
EQ = dict(str=lambda x: peak(peak(hp(x, 70), 300, -2), 3200, 2), brass=lambda x: peak(peak(hp(x, 45), 350, -2.5), 2600, 3), choir=lambda x: peak(peak(hp(x, 130), 700, -2.5), 3000, 2.5), gtr=lambda x: peak(hp(x, 80), 700, -2), drums=lambda x: comp(peak(x, 4500, 2), -12, 3, .012, .09, make=3), taiko=lambda x: peak(hp(x, 35), 260, -3), organ=lambda x: hp(x, 60), cym=lambda x: hp(x, 700), keys=lambda x: peak(x, 260, -2))

def desk():
    H, RM = hall(2.7, .028, 1, 3), hall(.55, .006, 1.4, 4); M, X = np.zeros((N + PAD, 2)), np.zeros((N + PAD, 2)); wet, room, wx = np.zeros_like(M), np.zeros_like(M), np.zeros_like(M)
    dead = np.ones(N + PAD)  # places where even the room stops
    for t0, t1 in ((15.7, 15.72), (20.62, 20.66), (35.45, 35.49), (45.29, 45.35), (56.38, 56.45), (62.7, 62.9), (71.34, 71.4), (73.25, 73.3), (75.12, 75.2), (79.56, 79.6)): i, j = int((t0 - .03) * SR), int(t1 * SR); dead[i:j] = np.minimum(dead[i:j], np.linspace(1, .0, j - i) ** .7)
    cuts = [int(t * SR) for t in (15.72, 62.9, 71.4, 75.2, 79.6)]
    for k, x in BUS.items():
        g, h, r = DESK[k]; x = EQ.get(k, lambda y: y)(x) * db(g); print(f'{k:6s} peak {20 * np.log10(np.abs(x).max() + 1e-9):6.1f}  rms {10 * np.log10((x[:N] ** 2).mean() + 1e-12):6.1f}')
        if k in ('sfx', 'amb'): X += x; wx += x * h; room += x * r
        else: M += x; wet += x * h; room += x * r
    def tails(w):  # a cut in the picture is a cut in the room
        out = np.zeros_like(w); e = [0] + cuts + [len(w)]
        for a, b in zip(e, e[1:]): seg = np.zeros_like(w); seg[a:b] = w[a:b]; y = verb(seg, H); q = min(len(w), b + int(.05 * SR)); y[q:] = 0; y[b:q] *= np.linspace(1, 0, q - b)[:, None]; out += y
        return out
    M += hp(tails(wet), 160) * 1.0 + hp(verb(room, RM), 120) * .5; X += hp(tails(wx), 90)
    duck = np.zeros(N + PAD); f = int(.13 * SR)
    for a, b, k in SPEECH: duck[int(a * SR) - f:int(b * SR) + f] = k
    duck = uniform_filter1d(uniform_filter1d(duck, f), f)
    M = peak(M, 1800, 0) * dead[:, None]; mid = bp(M, 900, 4200, 1); M = (M - mid * (duck * .045)[:, None]) * db(-duck)[:, None]
    X = X * dead[:, None] * db(-duck * .6)[:, None]
    ride = np.interp(np.arange(N + PAD) / SR, *zip(*RIDE)); M = comp(M, -13, 2, .025, .2); Y = (M + X * db(-1.5)) * db(ride)[:, None]; Y = peak(hp(Y, 28), 42, -5, .8); Y = Y + hp(Y, 5200, 1) * .75; Y = comp(Y, -9, 2.2, .02, .16)
    S = (Y[:, 0] - Y[:, 1]) / 2; C = Y.mean(1); S = hp(S, 140); Y = np.stack([C + S * 1.12, C - S * 1.12], 1); Y = np.tanh(Y * db(3) * .8) / .8
    Y = limit(Y); Y[:N] = fade(Y[:N], .02, 1.1); return Y[:N] * db(-3)  # room for the narration, which plays beside it
# the long shape, in dB: the first fight is not allowed to be the loudest thing
RIDE = [(0, -1), (14, -1), (15.7, 0), (15.73, 0), (20.6, 0), (20.66, -1), (22.4, -3), (30, -2), (31, -.5), (32, -2), (35.4, -2), (35.5, -.5), (41, -2), (45.3, -1), (45.35, -.5), (51, -4), (56.3, -.5), (56.45, 1), (59, -2), (62.7, 0), (62.9, 2.2), (67, 0), (71.4, -2.5), (73.25, -1), (73.3, -.5), (75.2, 1.5), (79.6, 1.5), (81, -3.5), (92, -4)]

if __name__ == '__main__':
    music(); effects(); y = desk(); w = OUT if OUT.endswith('.wav') else OUT + '.tmp.wav'; sf.write(w, y, SR, subtype='PCM_16')
    if w != OUT: subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-c:a', 'libmp3lame', '-b:a', '192k', '-write_xing', '1', '-map_metadata', '-1', '-f', 'mp3', OUT], check=True); os.remove(w)
