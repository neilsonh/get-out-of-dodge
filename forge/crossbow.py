import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import deliver, flight, hide, timber, tube
from paint import plain, steel
from shapes import bridge, block, cut, eased, lathe, loft, place, rivet, slab, strap

args = sys.argv[sys.argv.index('--') + 1:]
pack.clear()
oak = timber('oak', (0.24, 0.1, 0.038), (0.085, 0.029, 0.011))
ash = timber('ash', (0.44, 0.27, 0.12), (0.26, 0.13, 0.05), coarse=0.6, wear=0.4)
iron = steel('iron', (0.075, 0.07, 0.066), bare=(0.36, 0.34, 0.31), rough=0.5, wear=1.1, warm=(0.15, 0.085, 0.045))
spring = steel('spring', (0.15, 0.142, 0.132), bare=(0.42, 0.41, 0.39), rough=0.36, wear=0.9, warm=(0.13, 0.085, 0.05))
hemp = hide('hemp', (0.42, 0.31, 0.17), 0.82, 1500, 0.3, 0.12)
horn = hide('horn', (0.62, 0.53, 0.37), 0.34, 210, 0.2, 0.02)
vane = hide('vane', (0.32, 0.12, 0.05), 0.7, 800, 0.4)
brass = plain('brass', (0.62, 0.40, 0.13), 0.3, 1.0)
paints = [oak, ash, iron, spring, hemp, horn, vane, brass]
OAK, ASH, IRON, SPRING, HEMP, HORN, VANE, BRASS = (paint.material for paint in paints)
AXIS = 47


def tiller():
    stock = loft('stock', [
        (-332, -36, 17, 39, 3), (-300, -34, 19, 40, 3), (-240, -28, 18, 34, 3), (-180, -17, 16, 26, 2.8), (-120, -6, 15.5, 20, 2.6), (-70, 2, 16, 18.5, 2.6), (-30, 11, 18, 21, 3),
        (6, 19, 22, 26, 5), (50, 19, 23, 26.5, 6), (100, 20, 22.5, 25.5, 6), (190, 22, 21, 23.5, 5), (270, 23, 21, 22.5, 5), (322, 24, 20.5, 21.5, 6),
    ], OAK, count=36, fine=5)
    eased(stock, 1.4, 2, 50)
    cut(stock, block('groove', (72, 340), (-4.6, 4.6), (40.5, 60), OAK, 0), block('well', (22, 64), (-14, 14), (14, 60), OAK, 0))
    chips = []
    for way in (-1, 1):
        for i in range(8):
            x = 96 + i * 21
            chips.append(slab('chip', [(x, 34), (x + 8, 25), (x, 16), (x - 8, 25)], way * 20.2, way * 30, OAK, 0))
        chips.append(slab('line', [(80, 11), (270, 13), (270, 10.6), (80, 8.6)], way * 21, way * 30, OAK, 0))
        chips.append(slab('line', [(80, 40), (270, 40.6), (270, 38.4), (80, 37.8)], way * 21, way * 30, OAK, 0))
    cut(stock, *chips)
    return [stock]


def irons():
    butt = [slab('butt', [(-338, -74, 4), (-338, 3, 4), (-331, 4), (-331, -75)], -18, 18, IRON, 1.2, 2)]
    plates = [slab('plate', [(-4, 32, 8), (18, 41, 4), (74, 41, 4), (92, 26, 8), (74, 8, 6), (10, 4, 6)], way * 21.5, way * 25, IRON, 0.7) for way in (-1, 1)]
    pins = [lathe('pin', [(-27.5, 2), (-27, 4.4), (27, 4.4), (27.5, 2)], BRASS, z=30, axis='Y', at=44, sides=18), lathe('pin', [(-27, 1.6), (-26.6, 3.2), (26.6, 3.2), (27, 1.6)], IRON, z=14, axis='Y', at=56, sides=14)]
    rivets = [rivet('rivet', x, z, way, 25, 2.4, IRON, 1.2) for way in (-1, 1) for x, z in ((8, 27), (82, 26), (72, 36), (18, 11))]
    lugs = [lathe('lug', [(-36, 3), (-35, 5.6), (-22, 5), (22, 5), (35, 5.6), (36, 3)], IRON, z=24, axis='Y', at=150, sides=16)]
    bands = []
    for x, wide in ((-14, 12), (286, 14)):
        middle = 14 if x < 0 else 23
        half, high = (20.5, 24) if x < 0 else (22.4, 23.6)
        ring = [(-half, middle + high, 4), (half, middle + high, 4), (half, middle - high, 7), (-half, middle - high, 7)]
        from shapes import rounded
        mesh = bmesh.new()
        line = rounded(ring, 4)
        rows = []
        for along, grow in ((x, 0), (x, 1.9), (x + wide, 1.9), (x + wide, 0)):
            rows.append([(along, y * (1 + grow / half), middle + (z - middle) * (1 + grow / high)) for y, z in line])
        bridge(mesh, rows + rows[:1], caps=False)
        bands.append(eased(place('band', mesh, IRON), 0.4))
    rear = slab('rear', [(-2, 40), (16, 40), (12, 47), (9.5, 71, 2), (5.5, 71, 2), (3, 47)], -9, 9, IRON, 0.8)
    cut(rear, slab('notch', [(-10, 62), (30, 62), (30, 90), (-10, 90)], -3, 3, IRON, 0))
    front = [lathe('post', [(44, 2.2), (60, 1.8), (69, 1.3)], IRON, axis='Z', at=318, sides=12), lathe('bead', [(66.6, 0.6), (67.4, 1.9), (69, 2.5), (70.6, 1.9), (71.4, 0.5)], BRASS, axis='Z', at=318, sides=14), block('foot', (311, 325), (-8, 8), (43, 47), IRON, 1)]
    stirrup = tube('stirrup', [(322, 24, 24), (346, 27, 23), (366, 40, 22), (398, 50, 22), (432, 47, 22), (450, 26, 22), (454, 0, 22), (450, -26, 22), (432, -47, 22), (398, -50, 22), (366, -40, 22), (346, -27, 23), (322, -24, 24)], 5.6, IRON, sides=12, flat=0.72, fine=4)
    return [*butt, *plates, *pins, *rivets, *lugs, *bands, rear, *front, stirrup]


def lashing():
    ropes = []
    for way in (-1, 1):
        for i, (off, lift) in enumerate(((21, 0), (27, 1.5), (33, 0.5), (39, 1))):
            y = way * off
            inner = way * (22 + i * 1.5)
            ropes.append(tube('lash', [(292 - i * 3, inner, 23 + lift), (322, way * (off - 1), 60 + lift), (334, y, 67 + lift), (344, y, 60), (346, y, 45), (344, y, 30), (334, y, 22 - lift), (318, way * (off - 1), 20)], 3.5, HEMP, sides=9, lobes=3, pitch=16, closed=True, fine=5))
    for i in range(4):
        x = 292 - i * 7.4
        half, low, high = 25 + (i % 2) * 0.6, -3.6, 48.6
        ropes.append(tube('wrap', [(x, -half, 23), (x, -half, 44), (x, -half + 6, high), (x, 0, high + (0 if i else 1)), (x, half - 6, high), (x, half, 44), (x, half, 23), (x, half - 1, 4), (x, half - 8, low), (x, 0, low - 1), (x, -half + 8, low), (x, -half + 1, 4)], 3.5, HEMP, sides=9, lobes=3, pitch=16, closed=True, fine=4))
    return ropes[:8] + ropes[9:]


def prod(way):
    mesh = bmesh.new()
    rings = []
    steps = 18
    for i in range(steps + 1):
        s = i / steps
        y = 270 * s
        back = -math.sin(s * math.pi * 0.62) * 9 + 43 * s ** 3
        tall = 17.5 - 9 * s ** 1.15
        thick = 6.4 - 3 * s
        ring = []
        for u, v in ((-1, -0.45), (-0.55, -1), (0.55, -1), (1, -0.45), (1, 0.45), (0.6, 1), (-0.6, 1), (-1, 0.45)):
            ring.append((330 - back + u * thick, way * (34 + y), 46 + v * tall))
        rings.append(ring)
    bridge(mesh, rings)
    leaf = eased(place('leaf', mesh, SPRING), 0.6, 1, 40)
    horns = [tube('horn', [(330 - 41, way * 290, 46), (330 - 45, way * 300, 46), (330 - 40, way * 309, 46), (330 - 31, way * 311, 46)], 4.6, SPRING, sides=10, flat=1.5, fine=4)]
    loops = [tube('loop', [(296 + 2, way * 296, 46 + 10), (292 - 4, way * 297, 46 + 4), (290 - 5, way * 297, 46), (292 - 4, way * 297, 46 - 4), (296 + 2, way * 296, 46 - 10), (302, way * 294, 46 - 6), (303, way * 294, 46), (302, way * 294, 46 + 6)], 2.6, HEMP, sides=8, lobes=3, pitch=12, closed=True, fine=4)]
    return [leaf, *horns, *loops]


def nut():
    wheel = lathe('wheel', [(-12.6, 15.2), (-12, 16.4), (12, 16.4), (12.6, 15.2)], HORN, z=30, axis='Y', at=44, sides=36)
    cut(wheel, lathe('catch', [(-20, 6), (20, 6)], HORN, z=49, axis='Y', at=60, sides=16), block('path', (20, 80), (-4.6, 4.6), (39, 60), HORN, 0), slab('sear', [(30, 10), (46, 10), (44, 18), (34, 19)], -20, 20, HORN, 0))
    return [eased(wheel, 0.5)]


def lever():
    bar = strap('bar', [(60, 15), (52, -12, 12), (36, -31, 16), (0, -38, 30), (-70, -42, 30), (-128, -38)], 11, 6.4, IRON, bevel=1.2)
    tip = tube('curl', [(-126, 0, -38.4), (-134, 0, -40.5), (-140, 0, -46.5), (-138, 0, -53)], 4.4, IRON, sides=10, fine=4)
    return [bar, tip]


def bolt():
    shaft = lathe('shaft', [(60, 5.2), (61, 6), (110, 6.6), (220, 6.4), (276, 5.6)], ASH, z=AXIS, sides=16)
    cut(shaft, slab('nock', [(50, AXIS - 2), (66, AXIS - 2), (66, AXIS + 2), (50, AXIS + 2)], -10, 10, ASH, 0))
    mesh = bmesh.new()
    rings = []
    for x, wide, power in ((268, 7.4, 2), (286, 7, 2), (293, 5.6, 4), (299, 7.4, 8), (307, 7.6, 10), (344, 0.6, 10)):
        ring = []
        for i in range(24):
            angle = i / 24 * math.tau
            c, s = math.cos(angle), math.sin(angle)
            ring.append((x, math.copysign(abs(c) ** (2 / power), c) * wide, AXIS + math.copysign(abs(s) ** (2 / power), s) * wide))
        rings.append(ring)
    bridge(mesh, rings)
    head = eased(place('head', mesh, IRON), 0.3)
    vanes = [flight('vane', 74, 78, 5.4, 15, turn, VANE, thick=1.7, z=AXIS) for turn in (0.16, math.pi - 0.16, math.pi / 2)]
    binding = [tube('bind', [(x + i * 1.3, math.cos(i * 1.5) * 6.5, AXIS + math.sin(i * 1.5) * 6.5) for i in range(9)], 0.9, HEMP, sides=5, fine=2) for x in (66, 150)]
    return [shaft, head, *vanes, *binding]


def tool():
    handle = lathe('handle', [(30, 5), (60, 6.4), (120, 6), (170, 6.2), (176, 8.4), (180, 9), (184, 8.6)], IRON, axis='Z', sides=16)
    wood = lathe('hilt', [(180, 8), (184, 10.4), (200, 11.6), (225, 11), (250, 12), (262, 10.6), (268, 6)], OAK, axis='Z', sides=20)
    bridge_ = block('bridge', (-7, 7), (-33, 33), (24, 36), IRON, 2, 2)
    legs = [strap('leg', [(0, 32), (-4, 0, 30), (-14, -50, 60), (-6, -104)], 6, 13, IRON, y=way * 30.5, bevel=1.4) for way in (-1, 1)]
    claws = [strap('claw', [(0, 26), (12, 14, 6), (12, -6, 6), (3, -9, 4), (-3, -4)], 7, 5.6, IRON, y=way * 12, bevel=1) for way in (-1, 1)]
    return [handle, wood, bridge_, *legs, *claws]


middle = slab('middle', [(323.6, 28.5), (336.4, 28.5), (336.4, 63.5), (323.6, 63.5)], -36, 36, SPRING, 1.2)
made = {'body': [*tiller(), *irons(), *lashing(), middle], 'limbA': prod(1), 'limbB': prod(-1), 'nut': nut(), 'lever': lever(), 'load': bolt(), 'tool': tool()}
pivots = {'limbA': (330, 34, 46), 'limbB': (330, -34, 46), 'nut': (44, 0, 30), 'lever': (56, 0, 14), 'load': (180, 0, AXIS)}
eyes = [(-480, 330, 330), (760, -560, 420), (-420, -60, 240), (300, -760, -40)]
deliver('crossbow', args, made, paints, pivots, eyes, [(60, 0, 10), (120, 0, 10), (150, 0, 20), (60, 0, 0)], 2048, {'load': 0.9, 'tool': 0.7, 'nut': 0.9}, {'body': ('nut',), 'nut': ('body',)}, apart={'tool': (-40, 330, 40)})
