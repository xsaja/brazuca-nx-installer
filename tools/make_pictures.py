#!/usr/bin/env python3
"""brazuca-nx-installer: the page's pictures from the game's artwork, and its painted ones.

  python tools/make_pictures.py <the port's icon, 1024 x 1024> <the team, 2000 x 1125> <the team, 1125 x 2000>

Writes img/cup.webp (the trophy, cut out of the icon along an outline traced by hand), img/team.webp and img/team-tall.webp (the
first screen's background, wide and for phones, without their plain dark foot) and img/paint.webp (cream paper with green and orange paint, as the game's menus: made here from
noise). The artwork belongs to its owners (NOTICES.md). Needs Pillow and numpy.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

IMG = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'img')
# the trophy's outline, clockwise from the top, in thirds of the icon's pixels from (390, 395)
CUP = [(350, 63), (415, 67), (470, 80), (520, 102), (560, 132), (590, 167), (614, 207), (631, 247), (643, 282), (652, 320), (660, 352),
       (664, 385), (664, 418), (656, 442), (642, 480), (626, 520), (617, 560), (610, 592), (601, 640), (590, 690), (581, 740), (573, 800),
       (569, 840), (564, 880), (556, 920), (546, 960), (533, 1005), (516, 1040), (495, 1072), (478, 1102), (472, 1130), (476, 1160),
       (485, 1200), (488, 1240), (498, 1280), (513, 1320), (528, 1360), (538, 1386), (556, 1410), (568, 1440), (570, 1464), (581, 1476),
       (596, 1510), (606, 1545), (613, 1570), (626, 1605), (638, 1634), (632, 1650), (600, 1666), (550, 1680), (470, 1690), (370, 1694),
       (270, 1689), (190, 1675), (130, 1656), (107, 1638), (106, 1620), (120, 1580), (134, 1540), (143, 1518), (160, 1480), (167, 1467),
       (174, 1435), (187, 1402), (197, 1394), (202, 1365), (214, 1320), (220, 1285), (230, 1250), (242, 1215), (249, 1180), (250, 1140),
       (255, 1100), (254, 1067), (242, 1037), (227, 1012), (197, 972), (177, 932), (167, 880), (162, 840), (152, 772), (140, 712),
       (132, 662), (127, 627), (107, 592), (87, 557), (70, 522), (60, 482), (61, 455), (67, 420), (64, 390), (64, 335), (72, 285),
       (90, 235), (117, 190), (152, 149), (192, 114), (242, 87), (292, 71)]


def smooth(points, n=8):
    """A closed curve through the points (Catmull-Rom)."""
    p = np.array(points, float)
    a, b, c, d = np.roll(p, 1, 0), p, np.roll(p, -1, 0), np.roll(p, -2, 0)
    return [tuple(q) for i in range(len(p)) for t in np.arange(n) / n
            for q in [.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t ** 2 + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t ** 3)]]


def cup(icon):
    box = (404, 410, 616, 966)
    im = Image.open(icon).convert('RGB').crop(box)
    k = 4
    mask = Image.new('L', (im.width * k, im.height * k))
    ImageDraw.Draw(mask).polygon([((390 + x / 3 - box[0] + .5) * k, (395 + y / 3 - box[1] + .5) * k) for x, y in smooth(CUP)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(k * .55)).resize(im.size, Image.LANCZOS)
    # the icon's light comes through the edge: its last pixels take the colour of the ones further in
    rgb, m = np.asarray(im, float), np.asarray(mask, float) / 255
    inner = np.asarray(mask.filter(ImageFilter.MinFilter(7)), float) / 255
    blur = lambda a: np.asarray(Image.fromarray(np.clip(a, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3)), float)
    near = np.stack([blur(rgb[..., i] * inner) for i in range(3)], -1) / np.maximum(blur(inner * 255)[..., None] / 255, .02)
    edge = np.clip(1 - inner, 0, 1)[..., None] * .75
    out = np.dstack([rgb * (1 - edge) + near * edge, m * 255])
    Image.fromarray(np.clip(out, 0, 255).astype('uint8'), 'RGBA').save(os.path.join(IMG, 'cup.webp'), quality=88, method=6)


def team(wide, tall):
    im = Image.open(wide).convert('RGB').resize((2000, 1125), Image.LANCZOS).crop((0, 0, 2000, 900))
    im.save(os.path.join(IMG, 'team.webp'), quality=66, method=6)
    im = Image.open(tall).convert('RGB').resize((1125, 2000), Image.LANCZOS).crop((0, 290, 1125, 1290))
    im.save(os.path.join(IMG, 'team-tall.webp'), quality=62, method=6)


def noise(h, w, first, rng, octaves=6):
    """Cloudy noise, 0..1: random grids of ever smaller cells, added up."""
    out, amp, total = np.zeros((h, w)), 1.0, 0
    for o in range(octaves):
        n = first * 2 ** o
        g = Image.fromarray(rng.random((n * h // w + 2, n + 2)).astype('float32')).resize((w, h), Image.BICUBIC)
        out += np.asarray(g) * amp
        total += amp
        amp *= .55
    return (out - out.min()) / (out.max() - out.min())


def warped(h, w, first, rng):
    """The same, each point read from somewhere near: no square cell of the grid shows."""
    a, dy, dx = noise(h, w, first, rng), noise(h, w, 5, rng) - .5, noise(h, w, 5, rng) - .5
    y, x = np.mgrid[0:h, 0:w]
    return a[np.clip(y + dy * 420, 0, h - 1).astype(int), np.clip(x + dx * 420, 0, w - 1).astype(int)]


def paint():
    w, h, rng = 1600, 1000, np.random.default_rng(2014)
    y, x = np.mgrid[0:h, 0:w]
    x, y = x / w, y / h
    img = np.ones((h, w, 3)) * np.array([253, 244, 205.])
    lay = lambda c, a: np.copyto(img, img * (1 - a[..., None]) + np.array(c, float) * a[..., None])
    step = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1) ** 1.3
    wash, rough, grain = warped(h, w, 3, rng), warped(h, w, 6, rng), noise(h, w, 40, rng, 4)
    lay((250, 226, 120), step(wash, .45, .8) * .55)                                    # a yellow wash all over
    lay((248, 190, 70), step(1.15 - x + (rough - .5) * .9, .95, 1.25) * .7)            # orange at the left
    lay((238, 120, 50), step(1.1 - x + (wash - .5) * .8 - np.abs(y - .55) * .5, 1.0, 1.25) * .6)
    lay((150, 200, 70), step(x + (rough - .5) * .9 - .1 + (y - .5) * .3, .9, 1.2) * .75)  # green at the right
    lay((30, 140, 70), step(x + (wash - .5) * .7 + (y - .5) * .5, 1.1, 1.35) * .8)
    lay((40, 150, 75), step(y + (rough - .5) * .5 + np.abs(x - .5) * .5, 1.1, 1.3) * .85)   # and along the foot
    lay((14, 96, 52), step(y + (wash - .5) * .5 + np.abs(x - .5) * .6, 1.24, 1.42) * .9)
    img += (grain[..., None] - .5) * 16
    pic = Image.fromarray(np.clip(img, 0, 255).astype('uint8'))
    d = ImageDraw.Draw(pic, 'RGBA')
    for cx, cy, r, n, c in ((.06, .3, 90, 60, (232, 96, 40)), (.95, .62, 120, 70, (24, 120, 60)), (.12, .84, 110, 50, (30, 130, 66)), (.9, .14, 80, 40, (240, 170, 50))):
        for _ in range(n):  # drops
            a, q, s = rng.random() * 6.283, rng.exponential(r), rng.exponential(2.6) + .8
            px, py = cx * w + np.cos(a) * q, cy * h + np.sin(a) * q
            d.ellipse((px - s, py - s, px + s, py + s * .9), fill=(*c, int(90 + rng.random() * 110)))
    pic.filter(ImageFilter.GaussianBlur(.6)).save(os.path.join(IMG, 'paint.webp'), quality=58, method=6)


if __name__ == '__main__':
    cup(sys.argv[1])
    team(sys.argv[2], sys.argv[3])
    paint()
    for n in ('cup', 'team', 'team-tall', 'paint'):
        print(n, os.path.getsize(os.path.join(IMG, f'{n}.webp')))
