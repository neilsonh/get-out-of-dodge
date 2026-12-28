import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import deliver, flight, hide, timber, tube
from paint import plain, steel
from shapes import bridge, eased, lathe, loft, place, slab

args = sys.argv[sys.argv.index('--') + 1:]
pack.clear()
yew = timber('yew', (0.3, 0.13, 0.05), (0.11, 0.036, 0.013), axis='z', gloss=0.34, wear=0.5)
maple = timber('maple', (0.48, 0.29, 0.13), (0.3, 0.15, 0.06), axis='z', gloss=0.3, wear=0.4, coarse=0.7)
horn = hide('horn', (0.03, 0.024, 0.02), 0.3, 260, 0.5, 0.02)
leather = hide('leather', (0.14, 0.055, 0.022), 0.6, 620, 0.7, 0.16)
thread = hide('thread', (0.36, 0.05, 0.03), 0.7, 1500, 0.2)
cedar = timber('cedar', (0.42, 0.24, 0.1), (0.27, 0.13, 0.05), coarse=0.5, wear=0.2)
iron = steel('iron', (0.17, 0.168, 0.16), rough=0.36, wear=1.0)
feather = hide('feather', (0.55, 0.52, 0.46), 0.75, 700, 0.3)
cock = hide('cock', (0.42, 0.03, 0.02), 0.75, 700, 0.3)
paints = [yew, maple, horn, leather, thread, cedar, iron, feather, cock]
YEW, MAPLE, HORN, LEATHER, THREAD, CEDAR, IRON, FEATHER, COCK = (paint.material for paint in paints)
CURVE = [(0, 0), (150, 26), (320, 14), (480, -40), (570, -66), (610, -52)]


def riser():
    body = loft('body', [(-182, -13, 12.5, 2, 3), (-160, -9, 14.5, 6, 3), (-136, -1, 15, 12, 3), (-96, 7, 14, 18, 2.8), (-52, 6, 13, 18, 2.6), (-20, 2, 13.5, 16, 2.4), (22, 2, 13.5, 16, 2.4), (48, 8, 12, 18, 2.8), (62, 10, 9.5, 17, 3), (92, 8, 11, 18, 3), (136, -1, 15, 12, 3), (160, -9, 14.5, 6, 3), (182, -13, 12.5, 2, 3)], YEW, count=32, fine=6, across='Z')
    wrap = loft('wrap', [(-50, 6, 14.4, 19.6, 2.6), (-20, 2, 14.9, 17.4, 2.4), (22, 2, 14.9, 17.4, 2.4), (40, 6, 14, 18.4, 2.6)], LEATHER, count=32, fine=6, across='Z')
    seam = [tube('seam', [(-15 - 0.6, 2.2 * (-1) ** i, -44 + i * 7), (-15.4, -2.2 * (-1) ** i, -37 + i * 7)], 0.7, THREAD, sides=5, fine=2) for i in range(11)]
    cords = [tube('cord', [(2 + math.cos(a) * 19.2 + 4, math.sin(a) * 14.6, z) for a in [i / 10 * math.tau for i in range(10)]], 1.3, THREAD, sides=6, closed=True, fine=3) for z in (-52, -49.5, 41, 43.5)]
    shelf = slab('shelf', [(-14, 43), (22, 43), (22, 46.4), (-14, 46.4)], 8, 17, LEATHER, 0.8)
    return [body, wrap, *cords, shelf, *seam]


def sample(share):
    long = 0
    spots = []
    for i in range(len(CURVE) - 1):
        a, b, c, d = (CURVE[max(0, min(len(CURVE) - 1, i + k))] for k in (-1, 0, 1, 2))
        for k in range(8):
            t = k / 8
            spots.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    return spots + [CURVE[-1]]


def limb(way):
    line = sample(1)
    pieces = []
    for name, low, high, paint, grow in (('back', 1.6, 4.6, HORN, 0), ('core', -2, 1.8, MAPLE, 0.25), ('belly', -5.4, -1.8, YEW, 0)):
        rings = []
        for i, (out, ahead) in enumerate(line):
            s = i / (len(line) - 1)
            a, b = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
            long = math.hypot(b[0] - a[0], b[1] - a[1])
            tx, tz = (b[1] - a[1]) / long, (b[0] - a[0]) / long
            half = 17 - 10.5 * s ** 1.4 + grow
            slim = 1.15 - 0.45 * s
            ring = []
            for u, v in ((-1, low), (1, low), (1, high), (-1, high)):
                off = v * slim
                ring.append((-6 + ahead + tz * off, u * half, way * (130 + out - tx * off)))
            rings.append(ring)
        mesh = bmesh.new()
        bridge(mesh, rings)
        pieces.append(eased(place(name, mesh, paint), 0.7, 2, 40))
    pieces.append(loft('tip', [(way * (130 + 594), -62, 7.4, 6.4, 2.6), (way * (130 + 602), -60, 7, 6.4, 2.6), (way * (130 + 612), -56, 6, 6, 2.6), (way * (130 + 622), -50, 4, 4, 2.4)] [::1 if way > 0 else -1], HORN, count=16, fine=4, across='Z'))
    pieces += [tube('bind', [(x + math.cos(a) * 9, math.sin(a) * w, way * (130 + out)) for a in [i / 8 * math.tau for i in range(8)]], 1.2, THREAD, sides=5, closed=True, fine=3) for out, x, w in ((22, -1, 18), (25, -0.6, 18), (28, 0, 18))]
    loop = [(-60 + math.cos(a) * 8.4 - 1, math.sin(a) * 8.2, way * (130 + 598) - way * math.cos(a) * 6) for a in [i / 8 * math.tau for i in range(8)]]
    pieces.append(tube('loop', loop, 1.8, FEATHER, sides=6, lobes=3, pitch=6, closed=True, fine=3))
    return pieces


def arrow():
    shaft = lathe('shaft', [(-6, 3.4), (-4, 4.2), (6, 4.4), (12, 3.8), (690, 3.8)], CEDAR, sides=14)
    cuts = slab('nock', [(-12, -1.4), (4, -1.4), (4, 1.4), (-12, 1.4)], -8, 8, CEDAR, 0)
    from shapes import cut
    cut(shaft, cuts)
    vanes = [flight('vane', 22, 92, 3.2, 15, turn, COCK if i == 0 else FEATHER, thick=1, sweep=0.62) for i, turn in enumerate((0, math.tau / 3, 2 * math.tau / 3))]
    binds = [lathe('bind', [(x, 3.8), (x + 1, 4.5), (x + 7, 4.5), (x + 8, 3.8)], THREAD, sides=12) for x in (16, 114, 676)]
    socket = lathe('socket', [(684, 4.6), (700, 4.8), (712, 3)], IRON, sides=14)
    heads = [slab('head', [(700, -2), (694, -13), (716, -9), (746, 0), (716, 9), (694, 13), (700, 2)], -0.9, 0.9, IRON, 0.5)]
    return [shaft, *vanes, *binds, socket, *heads]


made = {'body': riser(), 'limbA': limb(1), 'limbB': limb(-1), 'load': arrow()}
pivots = {'limbA': (-6, 0, 130), 'limbB': (-6, 0, -130), 'load': (0, 0, 0)}
eyes = [(-500, 1500, 300), (-260, 240, 130), (-420, 160, 860), (420, 330, 110)]
deliver('bow', args, made, paints, pivots, eyes, [(150, 0, 0), (20, 0, 10), (-60, 0, 660), (180, 0, 0)], 1024, {'load': 0.8, 'body': 1.2}, apart={'load': (0, 12, 46)})
