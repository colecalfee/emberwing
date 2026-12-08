#!/usr/bin/env python3
"""Comparison sheets for the car review, from the frames dev/car-shots.mjs leaves in shots/car-review/.
002-overlay-on-reference.png: photo | render from the photo's camera | 50/50 blend | photo with the model's outlines
002-before-after.png: previous model (1-side-profile, 2-rear-three-quarter) above the new one."""
import json, os
from PIL import Image, ImageDraw
import numpy as np
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, '..', 'shots', 'car-review')
photo = Image.open(os.path.join(here, '..', 'reference', 'ref-01-profile.jpg')).convert('RGB')
r = Image.open(os.path.join(out, '_ref-camera.png')).convert('RGB')
(ax, ay), (bx, by) = json.load(open(os.path.join(out, '_ref-camera.json')))
F, R = (268., 793.), (812., 820.)  # wheel hubs in the photo
inv = complex(bx - ax, by - ay) / complex(R[0] - F[0], R[1] - F[1])  # photo px -> render px
a, b = inv.real, inv.imag
box, Z = (40, 480, 1078, 920), 1
W, H = (box[2] - box[0]) * Z, (box[3] - box[1]) * Z
P = photo.transform((W, H), Image.AFFINE, (1 / Z, 0, box[0], 0, 1 / Z, box[1]), resample=Image.BICUBIC)
c = (a, -b, ax - a * F[0] + b * F[1], b, a, ay - b * F[0] - a * F[1])
Rr = r.transform((W, H), Image.AFFINE, (c[0] / Z, c[1] / Z, c[0] * box[0] + c[1] * box[1] + c[2], c[3] / Z, c[4] / Z, c[3] * box[0] + c[4] * box[1] + c[5]), resample=Image.BICUBIC)
# outlines of the render: silhouette against sky/ground, and paint against glass/trim/tyre
A = np.asarray(Rr).astype(int)
orange = (A[:, :, 0] > 150) & (A[:, :, 0] - A[:, :, 2] > 90)
dark = A.sum(axis=2) < 200
cls = np.where(orange, 1, np.where(dark, 2, 0))
e = np.zeros(cls.shape, bool)
e[:-1, :] |= cls[:-1, :] != cls[1:, :]
e[:, :-1] |= cls[:, :-1] != cls[:, 1:]
O = np.asarray(P).copy()
O[e] = (0, 255, 255)
panels = [(P, 'reference photo'), (Rr, 'new model, same camera'), (Image.blend(P, Rr, 0.5), '50 / 50'), (Image.fromarray(O), 'model outlines on the photo')]
sheet = Image.new('RGB', (W * 2 + 12, H * 2 + 12), (24, 24, 24))
for i, (im, label) in enumerate(panels):
    x, y = (i % 2) * (W + 12), (i // 2) * (H + 12)
    sheet.paste(im, (x, y))
    d = ImageDraw.Draw(sheet)
    d.rectangle([x, y, x + 8 + 7 * len(label), y + 18], fill=(0, 0, 0))
    d.text((x + 4, y + 3), label, fill=(255, 255, 255))
sheet.save(os.path.join(out, '002-overlay-on-reference.png'))

rows = [('1-side-profile.png', '2-rear-three-quarter.png', 'before'), ('_after-side.png', '_after-rear-34.png', 'after')]
sheet = Image.new('RGB', (900 + 600 + 8, 330 * 2 + 8), (24, 24, 24))
for j, (s, q, label) in enumerate(rows):
    y = j * 338
    sheet.paste(Image.open(os.path.join(out, s)).convert('RGB').resize((900, 330)), (0, y))
    sheet.paste(Image.open(os.path.join(out, q)).convert('RGB').resize((600, 330)), (908, y))
    d = ImageDraw.Draw(sheet)
    d.rectangle([0, y, 60, y + 18], fill=(0, 0, 0))
    d.text((4, y + 3), label, fill=(255, 255, 255))
sheet.save(os.path.join(out, '002-before-after.png'))
for f in ('_ref-camera.png', '_ref-camera.json', '_after-side.png', '_after-rear-34.png'):
    os.remove(os.path.join(out, f))
print('wrote 002-overlay-on-reference.png, 002-before-after.png')
