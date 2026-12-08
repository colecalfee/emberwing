#!/usr/bin/env python3
"""Order and band levels of a steady engine render (raw float32 stereo, 48 kHz).
    python3 tests/sim/engine_orders.py <file.f32> <rpm>
Orders are multiples of crank speed: a flat six fires three times a turn, so order 3 is the
firing note; 1.5, 4.5 and 7.5 are the half orders that the two unequal banks leave behind."""
import sys, numpy as np
x = np.fromfile(sys.argv[1], dtype='<f4').reshape(-1, 2).mean(axis=1); rpm = float(sys.argv[2]); sr = 48000
x = x[: len(x) // 2 * 2]
w = np.hanning(len(x)); S = np.abs(np.fft.rfft(x * w)) / (w.sum() / 2); f = np.fft.rfftfreq(len(x), 1 / sr)
def lvl(lo, hi):
    m = (f >= lo) & (f < hi); return 10 * np.log10((S[m] ** 2).sum() + 1e-20)
crank = rpm / 60
orders = [0.5, 1, 1.5, 2, 3, 4.5, 6, 7.5, 9, 10.5, 12, 15, 18]
o = {k: lvl(k * crank * 0.97, k * crank * 1.03) for k in orders}
ref = max(o.values())
print(f"rpm {rpm:.0f}  rms {20*np.log10(np.sqrt((x**2).mean())+1e-12):.1f} dBFS  peak {np.abs(x).max():.2f}  crest {20*np.log10(np.abs(x).max()/np.sqrt((x**2).mean())):.1f} dB")
print("  orders (dB re strongest): " + "  ".join(f"{k:g}:{o[k]-ref:+.0f}" for k in orders))
bands = [(20, 120), (120, 300), (300, 800), (800, 2000), (2000, 5000), (5000, 12000)]
tot = lvl(20, 20000)
print("  bands (dB re total): " + "  ".join(f"{a}-{b}:{lvl(a,b)-tot:+.0f}" for a, b in bands))
harm = sum(10 ** (v / 10) for v in o.values()); print(f"  share of energy on those orders: {100*harm/10**(tot/10):.0f}%   centroid {np.sum(f*S**2)/np.sum(S**2):.0f} Hz")
