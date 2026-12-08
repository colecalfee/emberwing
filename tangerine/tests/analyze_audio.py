#!/usr/bin/env python3
"""Measure a captured clip's game audio against its driving trace.

    python3 tests/analyze_audio.py shots/clips/loose-bend-slide

Reads <base>.clip.wav and <base>.trace.txt, writes <base>.analysis.png (spectrogram,
band levels, stone-click rate, throttle / slide traces on one time axis) and prints a
JSON summary. This is how the mix was checked here: by measurement, not by ear.
"""
import json, sys, wave
import numpy as np
from PIL import Image, ImageDraw

base = sys.argv[1]
PREROLL = float(sys.argv[2]) if len(sys.argv) > 2 else 2.0

with wave.open(base + '.clip.wav') as w:
    sr = w.getframerate(); ch = w.getnchannels()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float32) / 32768
x = x.reshape(-1, ch).mean(axis=1)
dur = len(x) / sr

# ---- trace ----
tr = []
for line in open(base + '.trace.txt'):
    kv = dict(p.split('=', 1) for p in line.split() if '=' in p)
    tr.append({'t': float(kv['t']) - PREROLL, 's': float(kv['s']), 'v': float(kv['v']), 'thr': float(kv['thr']),
               'beta': float(kv['beta']), 'slide': float(kv['slide']), 'keys': kv.get('keys', '')})
T = np.array([r['t'] for r in tr])

# ---- STFT ----
N, HOP = 2048, sr // 100
win = np.hanning(N).astype(np.float32)
frames = 1 + (len(x) - N) // HOP
S = np.empty((frames, N // 2 + 1), dtype=np.float32)
for i in range(frames):
    S[i] = np.abs(np.fft.rfft(x[i * HOP:i * HOP + N] * win))
freqs = np.fft.rfftfreq(N, 1 / sr)
times = (np.arange(frames) * HOP + N / 2) / sr
def band(lo, hi):
    m = (freqs >= lo) & (freqs < hi)
    return 20 * np.log10(np.sqrt((S[:, m] ** 2).mean(axis=1)) + 1e-9)
bands = {'engine_40_400': band(40, 400), 'honk_400_1500': band(400, 1500), 'gravel_1500_5000': band(1500, 5000), 'air_5000_12000': band(5000, 12000)}

# ---- segments from the trace ----
def seg(cond):
    idx = [i for i, r in enumerate(tr) if cond(r) and 0 <= r['t'] < dur]
    if not idx: return None
    return T[idx[0]], T[idx[-1]]
summary = {'file': base + '.clip.wav', 'seconds': round(dur, 2), 'sample_rate': sr, 'peak_dbfs': round(float(20 * np.log10(np.abs(x).max() + 1e-9)), 1)}
def stats(name, t0, t1):
    m = (times >= t0) & (times < t1)
    summary[name] = {'t': [round(float(t0), 2), round(float(t1), 2)], **{b: round(float(v[m].mean()), 1) for b, v in bands.items()}}
stats('straight_run_in', 1.0, 4.0)
sl = seg(lambda r: r['slide'] > 2.0)
if sl: stats('rear_sliding', *sl)
bend = seg(lambda r: 2985 <= r['s'] <= 3025)
if bend: stats('bend_2985_3025', *bend)
after = seg(lambda r: 3035 <= r['s'] <= 3060)
if after: stats('after_hookup_3035_3060', *after)
# what the mixer itself decided (logged by the Audio class during the offline render)
import os
ev = json.load(open(base + '.events.json')) if os.path.exists(base + '.events.json') else {'trim': 0, 'events': [], 'slipEnv': []}
EV = [(t - ev['trim'], k) for t, k in ev['events'] if 0 <= t - ev['trim'] < dur]
summary['engine_lifts_at'] = [round(t, 2) for t, k in EV if k == 'lift']
summary['engine_back_on_gas_at'] = [round(t, 2) for t, k in EV if k == 'tipin']
summary['overrun_crackles'] = sum(1 for t, k in EV if k == 'crackle')
stone_t = np.array([t for t, k in EV if k == 'stone'])
summary['stones_total'] = int(len(stone_t))
for name in ('straight_run_in', 'rear_sliding', 'bend_2985_3025', 'after_hookup_3035_3060'):
    if name in summary:
        t0, t1 = summary[name]['t']
        summary[name]['stones_per_s'] = round(float(((stone_t >= t0) & (stone_t < t1)).sum() / max(1e-6, t1 - t0)), 1)
        summary[name].pop('clicks_per_s', None)
print(json.dumps(summary, indent=1))

# ---- picture ----
Wd, top = 1400, 30
H_spec, H_b, H_c, H_t = 300, 170, 90, 150
Ht = top + H_spec + H_b + H_c + H_t + 60
img = Image.new('RGB', (Wd, Ht), (16, 16, 18)); d = ImageDraw.Draw(img)
L, R = 70, Wd - 20
X = lambda t: L + (R - L) * t / dur
d.text((L, 8), base.split('/')[-1] + '  game audio, 48 kHz  (spectrogram 0-12 kHz log; bands dB; stones logged by the mixer per s; red line = lift, green = back on gas; throttle, rear slide m/s, body slip deg)', fill=(220, 220, 220))
# spectrogram (log frequency 40 Hz .. 12 kHz)
db = 20 * np.log10(S + 1e-6); db = np.clip((db - (db.max() - 80)) / 80, 0, 1)
fy = np.geomspace(40, 12000, H_spec)[::-1]
fi = np.searchsorted(freqs, fy)
cols = np.linspace(0, frames - 1, R - L).astype(int)
sub = db[cols][:, fi].T
rgb = np.stack([np.clip(sub * 2.2 - 0.6, 0, 1), np.clip(sub * 1.6 - 0.35, 0, 1) ** 1.3, np.clip(0.25 + sub * 0.9 - sub ** 3, 0, 1)], -1)
img.paste(Image.fromarray((rgb * 255).astype(np.uint8)), (L, top))
for f in (100, 300, 1000, 3000, 10000):
    y = top + int(np.interp(np.log(f), np.log(fy[::-1]), np.arange(H_spec)[::-1]))
    d.text((8, y - 6), f'{f if f < 1000 else str(f // 1000) + "k"}Hz', fill=(150, 150, 150))
# bands
y0 = top + H_spec + 10
colors = {'engine_40_400': (255, 150, 60), 'honk_400_1500': (240, 220, 90), 'gravel_1500_5000': (120, 200, 255), 'air_5000_12000': (170, 170, 170)}
allv = np.concatenate(list(bands.values())); lo, hi = np.percentile(allv, 2), allv.max()
for i, (b, v) in enumerate(bands.items()):
    pts = [(X(t), y0 + H_b - (H_b * (vv - lo) / (hi - lo))) for t, vv in zip(times[::3], v[::3])]
    d.line(pts, fill=colors[b], width=2); d.text((L + 5 + 170 * i, y0), b, fill=colors[b])
# click rate
y1 = y0 + H_b + 10
hist, edges = np.histogram(stone_t, bins=int(dur * 10), range=(0, dur))
mx = max(1, hist.max())
for hcount, e0 in zip(hist, edges[:-1]):
    hgt = H_c * hcount / mx
    d.rectangle([X(e0), y1 + H_c - hgt, X(e0 + 0.1) - 1, y1 + H_c], fill=(120, 200, 255))
d.text((8, y1), f'stones\n(max {mx * 10}/s)', fill=(150, 150, 150))
for t, k in EV:
    if k in ('lift', 'tipin'): d.line([(X(t), top), (X(t), y1 + H_c)], fill=(255, 90, 90) if k == 'lift' else (90, 255, 140), width=1)
# trace
y2 = y1 + H_c + 15
def line(key, scale, col):
    pts = [(X(r['t']), y2 + H_t - H_t * min(1, max(0, (abs(r[key]) / scale)))) for r in tr if 0 <= r['t'] <= dur]
    d.line(pts, fill=col, width=2)
line('thr', 1, (255, 150, 60)); line('slide', 5, (120, 200, 255)); line('beta', 30, (230, 90, 90))
d.text((L + 5, y2), 'throttle 0-1', fill=(255, 150, 60)); d.text((L + 120, y2), 'rear slide 0-5 m/s', fill=(120, 200, 255)); d.text((L + 290, y2), '|body slip| 0-30 deg', fill=(230, 90, 90))
for t in range(0, int(dur) + 1, 2):
    d.line([(X(t), top), (X(t), y2 + H_t)], fill=(60, 60, 64)); d.text((X(t) - 6, y2 + H_t + 5), f'{t}s', fill=(160, 160, 160))
img.save(base + '.analysis.png')
