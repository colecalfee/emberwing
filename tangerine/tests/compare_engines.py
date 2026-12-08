#!/usr/bin/env python3
"""Compare the two engine clips written by `capture.mjs ... --engines=v001,v002`.

    python3 tests/compare_engines.py shots/clips/engine

The engine's own contribution is taken as (full mix) - (same render with the engine silenced).
That is close but not exact, because the master compressor acts on the whole mix.
Writes <base>.compare.png (both spectrograms on one time axis, the listening moments
marked) and prints per-moment numbers. Measurement only: it says nothing about how it sounds.
"""
import json, sys, wave
import numpy as np
from PIL import Image, ImageDraw

base = sys.argv[1]
rep = json.load(open(base + '.compare.json'))
ids = list(rep['engines'])

def read(p):
    with wave.open(p) as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float32) / 32768
    return x.reshape(-1, 2).mean(axis=1), sr

# rpm and load from the driving trace (trace time includes the preroll; clip time = trace - trim)
TR = []
for line in open(base + '.trace.txt'):
    kv = dict(p.split('=', 1) for p in line.split() if '=' in p)
    TR.append((float(kv['t']) - rep['trimSeconds'], float(kv['rpm']), float(kv['load'])))
TR = np.array(TR)
ev = rep['engines'][ids[0]]['events']
lift1 = next(t for t, k in ev if k == 'lift')
tipin = next(t for t, k in ev if k == 'tipin')
lift2 = [t for t, k in ev if k == 'lift'][1]
# windows picked from the trace (see README): what the engine is doing in each
moments = {
    'pull: full throttle, 2nd': (0.3, lift1 - 0.05),
    'lift + brake: throttle shut, rear wheels locked, engine at idle': (lift1 + 0.2, lift1 + 1.5),
    'overrun: throttle shut, 1st, revs held by the wheels': (3.95, 4.4),
    'part throttle through the bend, 1st': (5.5, tipin - 0.6),
    'exit: back on full throttle, 2nd': (tipin + 0.3, lift2 - 0.05),
}
def rpm_load(a, b):
    m = (TR[:, 0] >= a) & (TR[:, 0] <= b)
    return int(TR[m, 1].min()), int(TR[m, 1].max()), round(float(TR[m, 2].mean()), 2)
# same revs, different load: every trace step with 3,600-4,700 rpm, split by load
BAND = (3600, 4700)
def steps(cond):
    return [t for t, r, l in TR if BAND[0] <= r <= BAND[1] and cond(l) and t >= 0]
FULL, SHUT = steps(lambda l: l > 0.95), steps(lambda l: l < 0.05)

N, HOP = 4096, 480
def stft(x, sr):
    win = np.hanning(N).astype(np.float32)
    fr = 1 + (len(x) - N) // HOP
    S = np.stack([np.abs(np.fft.rfft(x[i * HOP:i * HOP + N] * win)) for i in range(fr)])
    return S, np.fft.rfftfreq(N, 1 / sr), (np.arange(fr) * HOP + N / 2) / sr

out = {'stems': 'engine = full mix - mix with engine silenced', 'moments': {}}
specs = {}
for id_ in ids:
    full, sr = read(f'{base}-{id_}.clip.wav')
    bare, _ = read(f'{base}-{id_}-noengine.clip.wav')
    eng = full - bare
    S, f, t = stft(eng, sr)
    specs[id_] = (stft(full, sr)[0], f, t)
    def seg(a, b):
        m = (t >= a) & (t <= b)
        P = (S[m] ** 2).mean(axis=0)
        lvl = 10 * np.log10(P.sum() + 1e-12)
        cen = float((P * f).sum() / P.sum())
        hi = 10 * np.log10(P[f > 1000].sum() / P.sum() + 1e-12)
        return {'level_dB': round(float(lvl), 1), 'centroid_Hz': round(cen), 'share_above_1kHz_dB': round(float(hi), 1)}
    o = {k: {**seg(*v), 'rpm_range': rpm_load(*v)[:2], 'mean_load': rpm_load(*v)[2]} for k, v in moments.items()}
    def pick(ts):
        m = np.zeros(len(t), bool)
        for x in ts: m |= np.abs(t - x) <= 1 / 60
        P = (S[m] ** 2).mean(axis=0)
        return 10 * np.log10(P.sum() + 1e-12), float((P * f).sum() / P.sum()), 10 * np.log10(P[f > 1000].sum() / P.sum() + 1e-12)
    a, b = pick(FULL), pick(SHUT)
    o[f'same revs ({BAND[0]}-{BAND[1]} rpm): full throttle vs throttle shut'] = {
        'steps': [len(FULL), len(SHUT)], 'level_change_dB': round(float(a[0] - b[0]), 1), 'centroid_full_vs_shut_Hz': [round(a[1]), round(b[1])],
        'share_above_1kHz_full_vs_shut_dB': [round(float(a[2]), 1), round(float(b[2]), 1)]}
    out['moments'][id_] = o
out['windows_s'] = {k: [round(v[0], 2), round(v[1], 2)] for k, v in moments.items()}
print(json.dumps(out, indent=1))

# picture: two spectrograms (full mix, 0-4 kHz, log magnitude) stacked, moments marked
Wd, Hh = 1400, 300
img = Image.new('RGB', (Wd, Hh * len(ids) + 30), (12, 12, 14))
d = ImageDraw.Draw(img)
for row, id_ in enumerate(ids):
    S, f, t = specs[id_]
    m = f <= 4000
    L = 20 * np.log10(S[:, m] + 1e-6)
    L = np.clip((L - (L.max() - 70)) / 70, 0, 1)
    xs = np.linspace(0, len(t) - 1, Wd).astype(int)
    ys = np.linspace(L.shape[1] - 1, 0, Hh).astype(int)
    G = (L[xs][:, ys].T * 255).astype(np.uint8)
    rgb = np.stack([G, (G * 0.75).astype(np.uint8), (G * 0.35).astype(np.uint8)], axis=-1)
    img.paste(Image.fromarray(rgb), (0, row * Hh))
    d.text((8, row * Hh + 6), f'{id_}  (full mix, 0-4 kHz)', fill=(255, 255, 255))
dur = specs[ids[0]][2][-1]
for tt, lab in ((lift1, 'lift'), (tipin, 'back on gas'), (lift2, 'lift')):
    x = int(tt / dur * Wd)
    d.line([(x, 0), (x, Hh * len(ids))], fill=(120, 200, 255), width=1)
    d.text((x + 3, Hh * len(ids) + 8), f'{lab} {tt:.1f}s', fill=(120, 200, 255))
img.save(base + '.compare.png')
