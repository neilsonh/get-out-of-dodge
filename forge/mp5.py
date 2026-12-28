import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import pistol
from shapes import MM, block, bridge, cut, lathe, loft, place, rivet, run, slab, strap
from smithy import work

BORE, TUBE = 46, 69
BUTT, MUZZLE = -314, 366

pack.clear()
words = etched('words', [('Kal. 9 mm x 19', 40, 57.6, 5.2), ('47 1183', 118, 42, 4.6)], (-90, 24), (200, 78), 1)
other = etched('other', [('4 / 86', 30, 38, 4.4)], (-90, 24), (200, 78), -1)
safe = etched('safe', [('S', -12, 24.4, 5.4)], (-40, 5), (40, 34), 1)
fire = etched('fire', [('E', -21.4, 17, 5.4), ('F', -19.6, 8.6, 5.4)], (-40, 5), (40, 34), 1)
shell = enamel('shell', (0.056, 0.057, 0.06), marks=(words, other), rough=0.4, wear=1.7, dust=0.6)
dark = enamel('dark', (0.036, 0.036, 0.038), rough=0.38, wear=1.7, dust=0.4)
frame = enamel('frame', (0.046, 0.047, 0.048), rough=0.46, wear=0.75, marks=((*safe, (0.75, 0.75, 0.72)), (*fire, (0.5, 0.035, 0.02))))
plastic = polymer('plastic', (0.036, 0.036, 0.036), wear=1.8, dust=1.0)
barrel_ = steel('barrel', (0.1, 0.1, 0.102), rough=0.3, wear=0.8, soft=0.3)
bright = steel('bright', (0.33, 0.325, 0.315), bare=(0.52, 0.51, 0.49), rough=0.26, wear=0.7, warm=(0.22, 0.2, 0.18))
tin = steel('tin', (0.115, 0.114, 0.114), rough=0.36, wear=1.1, warm=(0.14, 0.125, 0.11), grime=0.9)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, dark, frame, plastic, barrel_, bright, tin, brass, copper]
SHELL, DARK, FRAME, PLASTIC, BARREL, BRIGHT, TIN, BRASS, COPPER = (paint.material for paint in paints)


def skin(x, grow=0.0):
    half = [(math.sin(math.radians(a)) * (12.6 + grow), TUBE + math.cos(math.radians(a)) * (12.6 + grow)) for a in range(9, 100, 9)]
    half += [(11.4 + grow, 64), (11.2 + grow, 61.4), (12.2 + grow, 59), (15.2 + grow, 55.6), (16.2 + grow, 53), (16.4 + grow, 50), (16.4 + grow, 29 - grow)]
    return [(x, y, z) for y, z in [(-y, z) for y, z in half[::-1]] + [(0, TUBE + 12.6 + grow)] + half]


def hull(name, spots, paint):
    mesh = bmesh.new()
    bridge(mesh, [skin(x, grow) for x, grow in spots])
    return place(name, mesh, paint)


def receiver():
    body = hull('receiver', [(-90, -0.7), (-89, 0), (82, 0), (85, 0.9), (142, 0.9), (145, 0), (195, 0), (196, -0.6)], SHELL)
    cut(body, block('well', (93, 134), (-11, 11), (20, 44), DARK, 0))
    cut(body, slab('port', [(94, 44.5, 3), (143, 44.5, 3), (143, 59, 3), (94, 59, 3)], -24, -9, DARK, 0))
    cut(body, *[lathe('claw', [(-20, 3.6), (-9.6, 3.6)], DARK, z=TUBE + 6.5, axis='Y', at=x, sides=14) for x in (-24, 62)])
    cut(body, *[lathe('claw', [(9.6, 3.6), (20, 3.6)], DARK, z=TUBE + 6.5, axis='Y', at=x, sides=14) for x in (-24, 62)])
    made = [body]
    for way in (-1, 1):
        low, high = sorted((way * 15.6, way * 17.5))
        made.append(slab('press', [(-78, 45.6, 2.6), (78 if way > 0 else 70, 45.6, 2.6), (78 if way > 0 else 70, 51.6, 2.6), (-78, 51.6, 2.6)], low, high, SHELL, 0.85, 2))
        made.append(slab('press', [(150, 36, 2.6), (190, 36, 2.6), (190, 51, 2.6), (150, 51, 2.6)], low, high, SHELL, 0.85, 2))
        made.append(slab('press', [(-78, 33.6, 2), (60, 33.6, 2), (60, 37.8, 2), (-78, 37.8, 2)], *sorted((way * 15.6, way * 17.1)), SHELL, 0.7, 2))
        made += [rivet('weld', x, z, way, 17.1, 1.7, SHELL, 0.35) for x, z in ((90, 34), (138, 34), (90, 48))][:3 if way > 0 else 2]
        made += [rivet('weld', x, 65, way, 12, 1.5, SHELL, 0.3) for x in (4, 34)]
    made.append(hull('cap', [(-94, -0.6), (-93, 0.5), (-86, 0.7), (-85, 0)], DARK))
    made += [lathe('pin', [(-17.4, 2.4), (-17, 3.4), (17, 3.4), (17.4, 2.4)], DARK, z=z, axis='Y', at=x, sides=18) for x, z in ((-80, 19), (75, 19.5))]
    return made


def well():
    box = slab('magwell', [(89, 32), (90.5, 2, 1.5), (134, 2, 1.5), (138, 32)], -13.4, 13.4, SHELL, 1.4, 2)
    cut(box, slab('hollow', [(94.5, 60), (94.5, -5), (130.5, -5), (133, 60)], -10.8, 10.8, DARK, 0))
    lip = strap('lip', [(89.6, 4), (135, 4)], 28.2, 4.2, SHELL, bevel=1)
    cut(lip, slab('hollow', [(94, 60), (94, -5), (131, -5), (132, 60)], -10.8, 10.8, DARK, 0))
    lever = slab('paddle', [(84, 14), (88.4, 14), (88, -3, 2), (84.6, -15, 2), (81.6, -14, 2), (83.4, -2, 3)], -7, 7, DARK, 0.9, 2)
    button = lathe('button', [(-18.6, 3.2), (-18, 4.4), (-13, 4.6)], DARK, z=20, axis='Y', at=86, sides=20)
    return [box, lip, lever, button]


def lower():
    house = slab('house', [(-86, 30), (-86, 14, 4), (-60, 9.5, 8), (-26, 6, 6), (28, 6.4), (78, 9.4, 3), (80.6, 30)], -14.4, 14.4, FRAME, 1.5, 2)
    bow = strap('bow', [(24, 8), (27, -10, 10), (38, -23.4, 11), (62, -23.4, 11), (75, -12, 8), (78.4, 10)], 12, 2.4, FRAME, bevel=0.8, curve=7)
    grip = loft('grip', [(z, x, wide, deep, power) for z, x, deep, wide, power in ((9, -4, 25, 13.6, 4), (2, -5, 24, 13.8, 3.6), (-8, -8.4, 21.4, 14.2, 3), (-22, -12.6, 20.6, 15, 2.8), (-40, -18, 21.4, 15.8, 2.7), (-58, -24, 21.4, 16, 2.7), (-76, -29.4, 22.4, 16.4, 2.8), (-90, -33.6, 24.4, 16.8, 3), (-96, -35.4, 24.6, 16.8, 3), (-98, -36, 23, 15.4, 3))], PLASTIC, 36, 4, across='Z')
    for way in (-1, 1):
        cut(grip, *[slab('groove', [(-44 - i * 1.6 + k, -30 - i * 7.4) for k in (0,)] + [(4 - i * 2.1, -24 - i * 7.4), (4 - i * 2.1, -25.6 - i * 7.4), (-44 - i * 1.6, -31.6 - i * 7.4)], *sorted((way * 14.9, way * 22)), PLASTIC, 0) for i in range(7)])
    heel = lathe('screw', [(-98.8, 4.4), (-96, 4.8)], DARK, axis='Z', at=-36, sides=18)
    hub = lathe('hub', [(14, 8), (16.4, 8), (17.6, 7), (17.8, 0.8)], DARK, z=19, axis='Y', at=2, sides=26)
    arm = slab('arm', [(-3, 23.4, 3), (6, 25, 4), (26, 20, 2.6), (27, 15.4, 2.4), (4, 13.4, 5)], 16.4, 20.4, DARK, 1.1, 2)
    nub = slab('nub', [(17, 20.8, 1), (26, 18.8, 2), (26.4, 15.8, 2), (17, 15.2, 1)], 19.4, 23.2, DARK, 1, 2)
    far = lathe('far', [(-17, 6), (-16, 7), (-14, 7)], DARK, z=19, axis='Y', at=2, sides=24)
    return [house, bow, grip, heel, hub, arm, nub, far]


def stock():
    rows = [(-100, 53, 14.8, 21.6, 3), (-103, 53, 15.4, 22.6, 2.9), (-110, 51.6, 15.2, 22, 2.8), (-124, 47, 14.4, 19, 2.7), (-146, 40.8, 14, 16.4, 2.6), (-172, 36.4, 14.6, 18.4, 2.6), (-214, 27, 15.6, 27, 2.8), (-256, 16.4, 17, 37, 3), (-290, 8.6, 18.4, 45.4, 3.2), (-301, 6.6, 18.8, 47.6, 3.4)]
    body = loft('stock', [(x, z, wide, tall, power) for x, z, wide, tall, power in rows], PLASTIC, 40, 5)
    for way in (-1, 1):
        cut(body, slab('panel', [(-150, 38, 4), (-280, 12, 8), (-280, 0, 8), (-226, 12, 14), (-150, 32, 5)], *sorted((way * 12.8, way * 30)), PLASTIC, 0))
    plate = hull('back', [(-103, -2.4), (-102, -1.2), (-95, -1.2), (-94.4, 0.7), (-92, 0.7)], SHELL)
    pins = [lathe('push', [(-18, 3.4), (-17.4, 4.4), (17.4, 4.4), (18, 3.4)], BRIGHT, z=z, axis='Y', at=-97.6, sides=22) for z in (36, 50)]
    tops = ((-107, 74.6), (-112, 72.6), (-117, 69.8), (-122, 67), (-127, 64.6), (-132, 62.4), (-137, 60.4))
    cut(body, *[block('line', (x, x + 1.8), (-7.6, 7.6), (z - 2, z + 12), DARK, 0) for x, z in tops])
    spine = [slab('spine', [(-150, 50), (-214, 50), (-292, 51), (-292, 55.4, 2), (-256, 55), (-214, 55.4), (-184, 56, 6), (-150, 54)], -3.4, 3.4, PLASTIC, 0.7, 2)]
    pad = loft('pad', [(-300.6, 6.6, 18.4, 47.2, 3.4), (-303, 6.4, 18.8, 47.8, 3.4), (-311, 6, 18.4, 47.4, 3.4), (-314, 5.8, 16, 45, 3.4)], DARK, 40, 1)
    cut(pad, *[block('line', (-318, -312.6), (-30, 30), (z, z + 1.7), DARK, 0) for z in range(-30, 44, 7)])
    ring = strap('ring', [(-236, -9), (-236, -22, 6), (-216, -17, 6), (-216, -2)], 3.4, 3, DARK, bevel=0.8)
    return [body, plate, *pins, *spine, pad, ring]


def front():
    tube = lathe('tube', [(190, 11.2), (328, 11.2), (329, 12), (341, 12), (342.4, 10.6), (342.6, 4)], SHELL, z=TUBE, sides=32)
    cut(tube, slab('slot', [(222, TUBE + 1), (318, TUBE + 1), (318, TUBE + 6.6), (222, TUBE + 6.6)], 0, 20, DARK, 0), slab('notch', [(222, TUBE + 1), (232, TUBE + 1), (232, TUBE + 13), (222, TUBE + 13)], 2, 20, DARK, 0))
    core = lathe('core', [(200, 6.6), (322, 6.6)], BARREL, z=TUBE, sides=20)
    rows = [(192, 38.4, 20, 19.4, 3.4), (195, 38.2, 21.4, 20.8, 3.4), (206, 38, 23, 22, 3.3), (236, 37.6, 24.2, 22.8, 3.2), (270, 37.6, 24.2, 22.8, 3.2), (302, 38, 23, 21.8, 3.3), (312, 38.4, 21.6, 20.6, 3.4), (315, 38.6, 20, 19, 3.4)]
    hand = loft('hand', rows, PLASTIC, 40, 4)
    cut(hand, lathe('channel', [(180, 13.4), (330, 13.4)], PLASTIC, z=TUBE - 1, sides=28))
    for way in (-1, 1):
        cut(hand, *[slab('rib', [(214 + i * 13.4, 22, 2), (221 + i * 13.4, 22, 2), (221 + i * 13.4, 49, 2), (214 + i * 13.4, 49, 2)], *sorted((way * 22, way * 30)), PLASTIC, 0) for i in range(7)])
    pipe = lathe('barrel', [(196, 8.6), (322, 8.6), (324, 7.8), (340, 7.7), (341, 9.2), (346, 9.2), (347, 7.9), (351, 7.9), (352, 9.2), (356, 9.2), (357, 7.6), (365, 7.6), (366, 6.8)], BARREL, z=BORE, sides=30)
    cut(pipe, lathe('bore', [(346, 4.5), (365, 4.5), (367.5, 5.6)], DARK, z=BORE, sides=22))
    for turn in range(3):
        angle = math.radians(90 + turn * 120)
        y, z = math.cos(angle), math.sin(angle)
        cut(pipe, *[lathe('lug', [(340.4, 3.4), (347.6, 3.4)], BARREL, y=y * 10.8, z=BORE + z * 10.8, sides=12), lathe('lug', [(351.4, 3.4), (356.6, 3.4)], BARREL, y=y * 10.8, z=BORE + z * 10.8, sides=12)])
    brace = slab('brace', [(318, 37, 3), (334, 37, 3), (338, 60), (338, 74), (316, 74), (316, 60)], -9.6, 9.6, DARK, 1.6, 2)
    neck = slab('neck', [(319, 76), (337, 76), (334, 84, 3), (322, 84, 3)], -6.4, 6.4, DARK, 1.2, 2)
    hood = lathe('hood', [(320, 12.4), (321, 13.4), (335, 13.4), (336, 12.4)], DARK, z=95, sides=36)
    cut(hood, lathe('hole', [(310, 11), (345, 11)], DARK, z=95, sides=36))
    post = slab('post', [(326, 83), (331, 83), (329.6, 95), (327.4, 95)], -1.2, 1.2, DARK, 0.2)
    foot = lathe('foot', [(83, 4), (87, 2.6)], DARK, axis='Z', at=328.5, sides=16)
    swivel = strap('swivel', [(306, 69), (306, 82, 4), (315, 82, 4), (315, 69)], 3, 2.6, DARK, y=13.4, bevel=0.8)
    return [tube, core, hand, pipe, brace, neck, hood, post, foot, swivel]


def rear():
    base = slab('base', [(-74, 77), (-40, 77), (-41, 83.4, 2), (-47, 85, 2), (-68, 85, 2), (-73, 82, 2)], -11, 11, DARK, 1.2, 2)
    walls = [slab('wall', [(-70, 83), (-46, 83), (-48.6, 95, 4), (-55, 99.6, 4), (-63, 99.6, 4), (-69, 94, 4)], *sorted((way * 10.6, way * 13.4)), DARK, 0.9, 2) for way in (-1, 1)]
    drum = lathe('drum', [(84.6, 9.4), (85.4, 10), (99.6, 10), (101, 9)], DARK, axis='Z', at=-58.5, sides=40)
    cut(drum, lathe('sight', [(-80, 4), (-40, 4)], DARK, z=95, sides=24), lathe('cup', [(95, 7.4), (110, 7.4)], DARK, axis='Z', at=-58.5, sides=32))
    peep = lathe('peep', [(-60, 7.2), (-57, 7.2)], DARK, z=95, sides=28)
    cut(peep, lathe('eye', [(-70, 4.4), (-40, 4.4)], DARK, z=95, sides=24))
    screw = lathe('screw', [(-14.6, 2.4), (-13, 3)], BRIGHT, z=90, axis='Y', at=-58.5, sides=16)
    return [base, *walls, drum, peep, screw]


def handle():
    stem = lathe('stem', [(4, 3.4), (20, 3.4)], DARK, z=TUBE + 3.8, axis='Y', at=308, sides=16)
    knob = lathe('knob', [(17, 5), (18, 6.2), (24, 5.6), (34, 6.4), (39, 6.8), (42, 5.8), (43, 3)], PLASTIC, z=TUBE + 3.8, axis='Y', at=308, sides=26)
    for vert in knob.data.vertices:
        vert.co.x = 308 * MM + (vert.co.x - 308 * MM) * 1.25
        vert.co.z += max(0, vert.co.y - 16 * MM) * 0.28
        vert.co.x += max(0, vert.co.y - 16 * MM) * 0.3
    return [stem, knob]


def bolt():
    body = slab('bolt', [(88, 45, 1), (146, 45, 1), (146, 58, 2), (88, 58, 2)], -14.4, 8, BRIGHT, 1.2, 2)
    cut(body, block('claw', (120, 150), (-16, -12.6), (50, 53.4), DARK, 0))
    return [body, block('extractor', (122, 145), (-14.6, -12), (50.5, 53), DARK, 0.5)]


def trigger():
    return [slab('blade', [(33, 20, 3), (41, 20, 3), (45, 8, 6), (43.4, -4, 9), (47.6, -15.4, 2), (45, -16.6, 1), (39.4, -5, 8), (39.4, 6, 6), (34, 13, 4)], -4.4, 4.4, DARK, 1.3, 2)]


BEND = 420.0


def bent(along, far):
    angle = max(0, along - 46) / BEND
    return 112.6 + BEND - (BEND - far) * math.cos(angle), 42 - min(along, 46) - (BEND - far) * math.sin(angle)


def magazine():
    mesh = bmesh.new()
    rings = []
    ways = [-1, -0.95, -0.82, -0.5, -0.44, 0.02, 0.08, 0.5, 0.56, 0.86, 0.96, 1]
    raised = {-0.44: 1, 0.02: 1}
    for along in [0, 3, 14, 52, 56, *[56 + 150 * i / 14 for i in range(1, 14)], 202, 206, 214]:
        press = 0 if along < 53 or along > 204 else 1
        ring = []
        for face in (1, -1):
            for way in ways if face == 1 else ways[::-1]:
                wide = 10.2 - (2.8 if abs(way) == 1 else 0.8 if abs(way) > 0.94 else 0) - (1.3 * press if way in raised else 0)
                x, z = bent(along, way * 17.6)
                ring.append((x, face * wide, z))
        rings.append(ring)
    bridge(mesh, rings)
    body = place('magbody', mesh, TIN)
    cut(body, slab('mouth', [(98, 60), (129, 60), (129, 33), (98, 33)], -7.8, 7.8, DARK, 0))
    holes = [lathe('hole', [(way * 6, 2), (way * 14, 2)], DARK, z=bent(along, 8.6)[1], axis='Y', at=bent(along, 8.6)[0], sides=12) for along in range(74, 200, 22) for way in (-1, 1)]
    cut(body, *holes)
    floor = slab('floor', [bent(212, -19.4), bent(212, 19.4), bent(218.6, 20.2), bent(218.6, -20.2)], -12.2, 12.2, TIN, 1.2, 2)
    boss = lathe('boss', [(0, 3.4), (0.9, 3)], TIN, axis='Z', at=0, sides=16)
    x, z = bent(218.6, 0)
    for vert in boss.data.vertices:
        vert.co.x += x * MM
        vert.co.z = z * MM - vert.co.z
    catch = block('catch', (92, 96), (-4, 4), (12, 20), TIN, 0.6)
    return [body, floor, boss, catch, block('follower', (100, 127), (-7.4, 7.4), (32, 35), DARK, 1)]


made = {
    'body': [*receiver(), *well(), *lower(), *stock(), *front(), *rear()],
    'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*pistol(113, -2.4, 41, BRASS, COPPER), *pistol(113, 2.8, 36.4, BRASS, COPPER)],
}
marks = {
    'finger': (54 * MM, 0, -4 * MM), 'rightGrip': (-8 * MM, 0, -18 * MM), 'magazine': (113 * MM, 0, 10 * MM), 'leftGrip': (252 * MM, 0, 16 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (118 * MM, -18 * MM, 53 * MM),
    'sights': (-58 * MM, 0, 95 * MM), 'pull': (314 * MM, 52 * MM, 82 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 58 * MM, 'pull': 'L'}
work('mp5', made, paints, marks, notes, {'trigger': (36 * MM, 0, 18 * MM)}, {'action': 0.9, 'rounds': 0.6, 'bolt': 0.8}, {'trigger': ('body',), 'bolt': ('body',), 'body': ('trigger',)})
