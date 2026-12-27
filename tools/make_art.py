#!/usr/bin/env python3
"""brazuca-nx-installer: draws the page's own art: img/vine.svg (the night jungle's curling stems), img/ball.svg,
img/waves.svg (the curling sea of a coast city's loading screen), img/stamp.svg (a patch of paint with rough edges, for the
headings), img/streaks.svg (the ribbons of light) and img/crest.svg (the leaves over the line-up's board).

  python tools/make_art.py

A stem is drawn from its curvature: nearly straight at first, then turning ever faster, which closes it into a curl. Its
outline tapers with its length; a lighter strip along one side gives it its roundness.
"""
import math
import os
import random

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'img')


def stem(x, y, heading, length, width, bend, curl, turn=1, n=64):
    """Centre line and widths: heading in degrees (0 right, -90 up); bend and curl: curvature at the start and the end."""
    pts, a, step = [], math.radians(heading), length / n
    for i in range(n + 1):
        t = i / n
        pts.append((x, y, a, width * ((1 - t) ** .75 * .93 + .07)))
        a += turn * (bend + curl * t ** 3.2) * step
        x += math.cos(a) * step
        y += math.sin(a) * step
    return pts


def outline(pts, lo=-.5, hi=.5):
    def side(k, row):
        return [(x - math.sin(a) * w * k, y + math.cos(a) * w * k) for x, y, a, w in row]
    p = side(lo, pts) + side(hi, pts[::-1])
    return 'M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in p) + 'Z'


def leaf(x, y, heading, size):
    """A tropical leaf: one broad blade with its midrib, a little bent."""
    a = math.radians(heading)
    ux, uy, vx, vy = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)

    def at(along, across):
        return f'{x + (ux * along + vx * across) * size:.0f} {y + (uy * along + vy * across) * size:.0f}'
    return (f'<path d="M{at(0, 0)}C{at(.18, -.42)} {at(.66, -.4)} {at(1, .1)}C{at(.7, .3)} {at(.25, .34)} {at(0, 0)}Z" fill="url(#l)"/>'
            f'<path d="M{at(0, 0)}Q{at(.5, -.08)} {at(.94, .08)}" fill="none" stroke="#eaff8a" stroke-width="2" opacity=".6"/>')


def vine():
    # back to front; (x, y, heading, length, width, bend, curl, turn), the tone
    stems = [
        (stem(-40, 640, -62, 1050, 34, .0002, .0205, 1), 'c'),
        (stem(-30, 420, -40, 760, 30, .0004, .0300, 1), 'c'),
        (stem(150, 1010, -96, 1120, 50, .0004, .0200, 1), 'b'),
        (stem(-60, 860, -34, 940, 46, .0002, .0240, -1), 'b'),
        (stem(-50, 1000, -70, 1330, 78, .0002, .0165, 1), 'a'),
        (stem(330, 1010, -110, 760, 40, .0002, .0310, -1), 'a'),
        (stem(118, 610, -28, 470, 30, -.0006, .0480, 1), 'a'),
        (stem(40, 330, -78, 420, 22, .0003, .0560, 1), 'b'),
    ]
    body = []
    for pts, tone in stems:
        body.append(f'<path d="{outline(pts, -.62, .62)}" fill="#021109" opacity=".55"/>'
                    f'<path d="{outline(pts)}" fill="url(#{tone})"/>'
                    f'<path d="{outline(pts, -.36, -.1)}" fill="#f3ff9d" opacity="{dict(a=.62, b=.34, c=.16)[tone]}"/>')
    fronds = ''.join(leaf(*f) for f in [(206, 640, -24, 96), (204, 636, -78, 70), (64, 520, -12, 78), (318, 880, -36, 104), (314, 876, 24, 72), (22, 760, -58, 84)])
    threads = ''.join(f'<path d="M-20 {a}C160 {b} 330 {c} 700 {d}" stroke-width="{w}"/>' for a, b, c, d, w in
                      [(720, 420, 700, 330, 2), (560, 640, 300, 470, 1.4), (900, 610, 860, 560, 1.6)])
    grad = ''.join(f'<linearGradient id="{i}" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="{p}"/><stop offset=".5" stop-color="{q}"/>'
                   f'<stop offset="1" stop-color="{r}"/></linearGradient>'
                   for i, p, q, r in [('a', '#d3f03a', '#6fb81c', '#0d4a1f'), ('b', '#7cc021', '#2f7f22', '#07331a'),
                                      ('c', '#2c7a35', '#14502c', '#062617'), ('l', '#c3ea37', '#5fae22', '#1c6b27')])
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 1000"><defs>{grad}</defs>{"".join(body)}'
            f'{fronds}<g fill="none" stroke="#ffe98a" opacity=".55">{threads}</g></svg>\n')


def ball():
    # three blades that wind around the ball, each with its darker edge
    blade = 'M50 50C40 30 52 8 78 12C96 26 100 46 97 58C88 34 66 34 50 50Z'
    edge = 'M50 50C66 34 88 34 97 58C96 64 94 70 91 75C86 50 66 42 50 50Z'
    arms = ''.join(f'<g transform="rotate({r} 50 50)"><path d="{blade}" fill="{c}"/><path d="{edge}" fill="{d}"/></g>'
                   for r, c, d in [(0, '#1f8f3a', '#ffd400'), (120, '#0f63b8', '#ffd400'), (240, '#f0561d', '#ffd400')])
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="c"><circle cx="50" cy="50" r="48"/></clipPath>'
            '<radialGradient id="s" cx=".36" cy=".28" r=".8"><stop stop-color="#fff" stop-opacity=".55"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/>'
            '<stop offset="1" stop-color="#03140c" stop-opacity=".62"/></radialGradient></defs>'
            f'<g clip-path="url(#c)"><rect width="100" height="100" fill="#f6f8f2"/>{arms}</g><circle cx="50" cy="50" r="48" fill="url(#s)"/></svg>\n')


def svg(w, h, body, more=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}"{more}>{body}</svg>\n'


def fade(i, *stops, end='x2="1" y2="0"'):
    return f'<linearGradient id="{i}" {end}>' + ''.join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops) + '</linearGradient>'


def waves():
    # each wave is a sheaf of strands that rise together and curl over, the outer ones first; then the sea's own line in front
    def wave(x, heading, size, turn):
        out = ''
        for k in range(6):
            q = 1 - k * .115
            p = stem(x + turn * k * size * .11, 510, heading + turn * k * 3, size * 1.62 * q, size * .17 * q, .0002, 17 / size / q, turn, 34)
            tone = 'abc'[k % 3]
            out += (f'<path d="{outline(p, -.5, 1.05)}" fill="url(#{tone})"/><path d="{outline(p, -.5, -.36)}" fill="#e4fbff" opacity="{.8 - k * .09:.2f}"/>'
                    f'<path d="{outline(p, .3, .38)}" fill="#04283a" opacity=".45"/>')
        return out
    body = (wave(-60, -56, 330, 1) + wave(640, -58, 380, 1) + wave(1420, -124, 360, -1) + wave(180, -62, 480, 1) + wave(1690, -120, 500, -1)
            + wave(470, -50, 250, 1) + wave(1270, -128, 260, -1) + wave(930, -54, 230, 1))
    sea = ''.join(f'<path d="M0 {y}C200 {y - k} 330 {y + k} 560 {y}S900 {y - k} 1120 {y}S1480 {y + k} 1700 {y - k / 2:.0f}V520H0Z" fill="{c}"/>'
                  for y, k, c in ((436, 40, '#12718a'), (462, -30, '#0b4d62'), (488, 22, '#063542')))
    up = 'x1="0" y1="0" x2="0" y2="1"'
    return svg(1700, 520, '<defs>' + fade('a', (0, '#5fd6e6', 1), (.5, '#1c93b4', 1), (1, '#0a4560', 1), end=up) + fade('b', (0, '#2fb0c6', 1), (.6, '#126c86', 1), (1, '#083a4c', 1), end=up)
               + fade('c', (0, '#9deef2', 1), (.6, '#2aa3b8', 1), (1, '#0b5468', 1), end=up) + f'</defs>{body}{sea}')


def stamp():
    r = random.Random(7)
    top, foot, drops = [], [], ''
    for i in range(81):
        x = i * 5
        top.append((x, 7 + r.random() * 1.8 + (r.random() ** 9) * 6))
        foot.append((400 - x, 91 - r.random() * 2.2 + (r.random() ** 8) * 8))
    left = [(2 + r.random() * 3, y) for y in range(84, 8, -6)]
    right = [(398 - r.random() * 3, y) for y in range(12, 88, 6)]
    d = 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in top[1:-1] + right + foot[1:-1] + left) + 'Z'
    for _ in range(26):
        y = r.choice((r.uniform(9, 22), r.uniform(78, 90)))
        drops += f'<path d="M{r.uniform(8, 380):.0f} {y:.0f}h{r.uniform(5, 40):.0f}" opacity="{r.uniform(.12, .4):.2f}"/>'
    return svg(400, 100, '<defs>' + fade('g', (0, '#12a044', 1), (.55, '#0a8537', 1), (1, '#0a6f30', 1), end='x1="0" y1="0" x2="1" y2="1"')
               + f'</defs><path d="{d}" fill="url(#g)"/><g stroke="#054a20" stroke-width="1.6" fill="none">{drops}</g>', ' preserveAspectRatio="none"')


def streaks():
    lines = [('b', 'M-40 330C260 470 420 120 760 250S1240 420 1660 90', 7), ('b', 'M-40 352C250 500 430 150 770 268S1250 446 1660 120', 2.5), ('g', 'M-40 250C300 90 520 420 860 300S1330 60 1660 260', 6),
             ('y', 'M-40 410C330 250 600 380 860 210S1390 210 1660 330', 4), ('y', 'M-40 180C250 260 520 60 830 170S1320 330 1660 170', 2.5), ('w', 'M-40 290C280 330 560 230 840 330S1300 260 1660 380', 2)]
    defs = ''.join(fade(i, (0, c, 0), (.16, c, .95), (.4, c, .25), (.62, c, .3), (.86, c, .95), (1, c, 0), end='gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1600" y2="0"')
                   for i, c in (('b', '#1fa9e8'), ('g', '#7ed321'), ('y', '#ffd21f'), ('w', '#fff6c4')))
    return svg(1600, 500, f'<defs>{defs}</defs><g fill="none" stroke-linecap="round">' + ''.join(f'<path d="{d}" stroke="url(#{i})" stroke-width="{w}"/>' for i, d, w in lines) + '</g>')


def crest():
    # a fan of pointed leaves behind a dark hill, as over the line-up's board
    body = ''
    for i, (a, n) in enumerate([(-174, 128), (-14, 128), (-160, 132), (-28, 132), (-146, 128), (-42, 128), (-130, 122), (-58, 122), (-114, 118), (-74, 118), (-94, 116)]):
        body += leaf(150, 128, a, n)
    return svg(300, 130, '<defs>' + fade('l', (0, '#c9e93a', 1), (.6, '#6fb422', 1), (1, '#1f7428', 1), end='x1="0" y1="0" x2=".6" y2="1"') + fade('h', (0, '#1f8a3e', 1), (1, '#07351b', 1), end='x1="0" y1="0" x2="0" y2="1"')
               + f'</defs>{body}<path d="M52 130C62 82 104 56 150 56S238 82 248 130Z" fill="url(#h)" stroke="#d8f04a" stroke-width="3"/>')


if __name__ == '__main__':
    for name, text in (('vine.svg', vine()), ('ball.svg', ball()), ('waves.svg', waves()), ('stamp.svg', stamp()), ('streaks.svg', streaks()), ('crest.svg', crest())):
        with open(os.path.join(OUT, name), 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
        print(name, len(text))
