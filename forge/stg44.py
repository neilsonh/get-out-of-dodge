import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from rounds import light
from shapes import MM, block, bridge, cut, lathe, loft, place, rivet, run, slab, strap
from smithy import work

BORE = 46
GAS = 68
MUZZLE = 492
BEND, ARC = 560, 200

pack.clear()
left = etched('left', [('StG 44', -36, 50, 7), ('4176 z', 6, 50, 5.4), ('45', 34, 50, 5.4), ('S', -14, 19, 4.4), ('F', 14, 19, 4.4), ('E', 54, 23, 4), ('D', 66, 23, 4)], (-70, 10), (120, 62), 1)
frame = steel('frame', (0.118, 0.115, 0.107), rough=0.42, wear=1.8, warm=(0.135, 0.108, 0.082), marks=(left,), ridge=4)
dark = steel('dark', (0.074, 0.073, 0.071), rough=0.38, wear=1.6)
tube = steel('tube', (0.09, 0.089, 0.086), rough=0.38, wear=0.8, soft=0.4)
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.26, wear=0.6, warm=(0.27, 0.25, 0.22))
tin = steel('tin', (0.104, 0.102, 0.097), rough=0.44, wear=0.7, warm=(0.13, 0.108, 0.086))
wood = laminate('wood', (0.33, 0.165, 0.066), (0.165, 0.071, 0.026), 2.4)
brass = plain('brass', (0.4, 0.33, 0.2), 0.34, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [frame, dark, tube, bright, tin, wood, brass, copper]
FRAME, DARK, TUBE, BRIGHT, TIN, WOOD, BRASS, COPPER = (paint.material for paint in paints)


def shell(half, start, end, name):
    return run(name, half + [(-y, z, *rest) for y, z, *rest in half[::-1]], start, end, FRAME, 1, 2)


def receiver():
    profile = [(17.4, 28), (17.4, 54, 5), (13.4, 60, 4), (13.4, 74, 6), (7, 79, 5)]
    body = shell(profile, -92, 176, 'receiver')
    cut(body, block('hollow', (-80, 172), (-11, 11), (20, 72), DARK, 0))
    cut(body, slab('port', [(72, 53, 3), (138, 53, 3), (138, 70, 3), (72, 70, 3)], -26, -8, DARK, 0), slab('track', [(44, 60, 2), (126, 60, 2), (126, 67.4, 2), (44, 67.4, 2)], 8, 26, DARK, 0))
    cut(body, slab('slope', [(-100, 66), (-66, 82), (-100, 90)], -30, 30, DARK, 0))
    made = [body]
    for way in (-1, 1):
        low, high = sorted((way * 16.4, way * 19))
        made.append(slab('press', [(-78, 41, 3), (62, 41, 3), (62, 46, 3), (-78, 46, 3)], low, high, FRAME, 1.1, 2))
        made.append(slab('press', [(-78, 31.6, 2), (62, 31.6, 2), (62, 35.6, 2), (-78, 35.6, 2)], low, high, FRAME, 1.1, 2))
        made.append(slab('press', [(146, 34, 3), (170, 34, 3), (170, 52, 3), (146, 52, 3)], low, high, FRAME, 1.1, 2))
        made += [rivet('pin', x, z, way, 17, r, BRIGHT, 1) for x, z, r in ((-84, 38, 4), (69, 38, 3), (158, 43, 3))]
    cut(body, *[slab('channel', [(low, 78), (low + 2, 90), (high - 2, 90), (high, 78)], -3.6, 3.6, DARK, 0) for low, high in ((-60, -45), (-19, -13), (13, 68), (166, 174))])
    spine = [slab('rib', [(x, 77, 2), (x + 5, 80.6, 2), (x + 12, 80.6, 2), (x + 17, 77, 2)], -8, 8, FRAME, 1, 2) for x in (-40, -8, 146)]
    made += [rivet('weld', x, 66, way, 13, 1.7, FRAME, 0.7) for way in (-1, 1) for x in range(-60, 40, 16)]
    made += rear(profile)
    door = slab('door', [(74, 40, 2), (136, 40, 2), (136, 52, 1), (74, 52, 1)], -20.6, -17.2, FRAME, 0.7, 2)
    hinge = lathe('hinge', [(68, 1.8), (142, 1.8)], BRIGHT, y=-19.4, z=52.6, sides=14)
    return [*made, *spine, door, hinge]


def rear(profile):
    wide = [(y + 1.3, z + (1.3 if z > 70 else 0), *rest) for y, z, *rest in profile]
    hood = shell(wide, -99, -69, 'hood')
    cut(hood, slab('slope', [(-110, 60.6), (-99, 65.8), (-71, 80.6), (-71, 95), (-110, 95)], -30, 30, FRAME, 0))
    cut(hood, *[slab('step', [(-73.4, 20), (-73.4, 90), (-72, 90), (-72, 20)], *sorted((way * 18, way * 26)), DARK, 0) for way in (-1, 1)])
    lean = math.atan2(14.8, 28)
    ahead, high = (math.cos(lean), math.sin(lean)), (-math.sin(lean), math.cos(lean))
    spot = lambda along, up: (-99 + ahead[0] * along + high[0] * up, 65.8 + ahead[1] * along + high[1] * up)
    cut(hood, slab('inset', [spot(4, -1.5), spot(28, -1.5), spot(28, 6), spot(4, 6)], -8.6, 8.6, DARK, 0))
    bars = [slab('bar', [spot(a, -2), spot(a + 0.8, 0.9), spot(a + 2.2, 0.9), spot(a + 3, -2)], -7.2, 7.2, FRAME, 0.4, 2) for a in (6, 10.6, 15.2, 19.8)]
    plate = run('plate', [(-14.6, 32, 4), (-14.6, 56, 5), (-10, 63.5, 4), (10, 63.5, 4), (14.6, 56, 5), (14.6, 32, 4)], -101.6, -97, DARK, 1.1, 2)
    studs = [lathe('stud', [(-103.6, 1.6), (-103, 2.6), (-100, 2.8)], BRIGHT, y=y, z=58.6, sides=20) for y in (-8.4, 8.4)]
    return [hood, *bars, plate, *studs]


def lower():
    body = slab('lower', [(-88, 31), (-88, 18, 5), (-60, 8, 7), (-34, 5, 3), (72, 5, 3), (72, 31)], -14, 14, FRAME, 2, 3)
    cut(body, block('slot', (22, 50), (-4, 4), (-2, 16), DARK, 0))
    well = slab('well', [(72, 34), (73, -6, 2), (82, -14, 3), (139, -8, 3), (143, 34)], -16, 16, FRAME, 1.8, 3)
    cut(well, slab('mouth', [(82, 34), (83, -30), (134, -30), (134, 34)], -12, 12, DARK, 0))
    cut(well, *[slab('panel', [(82, 26, 3), (83, 0, 3), (133, 4, 3), (134, 26, 3)], *sorted((way * 15.2, way * 20)), FRAME, 0) for way in (-1, 1)])
    ribs = [slab('rib', [(x, 2, 1.4), (x + 4, 2, 1.4), (x + 4, 25, 1.4), (x, 25, 1.4)], *sorted((way * 14.8, way * 16.6)), FRAME, 0.7, 2) for x in (92, 106, 120) for way in (-1, 1)]
    push = lathe('push', [(-21, 6), (-20, 7.4), (-15, 7.4)], DARK, z=12, axis='Y', at=80, sides=26)
    hub = lathe('hub', [(13.6, 6), (17, 6), (18, 5)], DARK, z=19, axis='Y', at=0, sides=28)
    lever = slab('lever', [(-3, 14.6, 3), (20, 16.6, 2), (20, 21.4, 2), (-3, 23.4, 3)], 16.4, 19.6, DARK, 1, 2)
    fire = lathe('fire', [(-18, 3.6), (-17, 4.8), (17, 4.8), (18, 3.6)], BRIGHT, z=17, axis='Y', at=58, sides=22)
    pins = [rivet('pin', x, z, way, 13.6, 3.4, BRIGHT, 1) for way in (-1, 1) for x, z in ((-66, 22), (34, 18))]
    bow = strap('bow', [(10, 7), (11, -11, 8), (22, -23, 8), (54, -23, 8), (70, -13, 6), (76, 2)], 12, 3, FRAME, bevel=1, curve=7)
    rows = [(8, -10, 12, 21, 3.2), (0, -11, 13.6, 20.6, 3), (-14, -15, 15, 19.6, 2.7), (-36, -22, 15.8, 20, 2.6), (-60, -31, 16, 21, 2.6), (-82, -39.4, 16, 22, 2.8), (-94, -44, 15.4, 21.4, 3), (-98, -45.4, 13, 19, 3)]
    grip = loft('grip', rows, WOOD, 40, 4, across='Z')
    screw = lathe('screw', [(-17.4, 4), (-16.6, 5.4), (16.6, 5.4), (17.4, 4)], BRIGHT, z=-46, axis='Y', at=-27, sides=24)
    return [body, well, *ribs, push, hub, lever, fire, *pins, bow, grip, screw]


def stock():
    rows = [(-88, 40, 13, 20, 3.6), (-92, 39.6, 15.6, 23, 3.4), (-112, 36, 17, 26, 3), (-160, 25, 18, 32, 2.8), (-220, 9, 19, 42, 2.8), (-280, -8, 20, 53, 2.8), (-316, -18, 20.4, 59, 2.9)]
    body = loft('stock', rows, WOOD, 48, 5)
    cut(body, slab('slot', [(-226, -50), (-206, -44), (-206, -10, 4), (-226, -14, 4)], -40, 40, WOOD, 0))
    plate = loft('plate', [(-315, -18, 20.6, 59.4, 2.9), (-319, -18.4, 20.6, 59.4, 2.9), (-321.6, -18.6, 19, 57.6, 2.9)], DARK, 48, 1)
    cut(plate, *[block('line', (-324, -321), (-24, 24), (z, z + 1.1), DARK, 0) for z in range(-72, 38, 5)])
    lid = slab('lid', [(-312, 41, 2), (-280, 45, 2), (-280, 48, 2), (-312, 43.6, 2)], -8, 8, DARK, 1, 2)
    ferrule = loft('ferrule', [(-90, 40, 16, 23, 3.6), (-91, 40, 17.4, 24.4, 3.6), (-104, 37.6, 17.8, 25.6, 3.4), (-105, 37.6, 16, 24, 3.4)], FRAME, 44, 1)
    pin = lathe('pin', [(-19, 4), (-18, 5.4), (18, 5.4), (19, 4)], BRIGHT, z=30, axis='Y', at=-97, sides=26)
    return [body, plate, lid, ferrule, pin]


def front():
    guard = run('guard', [(-9, 23, 5), (-17, 30, 6), (-18, 46, 6), (-11, 58, 5), (11, 58, 5), (18, 46, 6), (17, 30, 6), (9, 23, 5)], 174, 332, FRAME, 1.4, 2)
    cut(guard, *[slab('vent', [(x, 28.6, 3), (x + 17, 28.6, 3), (x + 17, 35, 3), (x, 35, 3)], *sorted((way * 10, way * 26)), DARK, 0) for x in range(190, 316, 26) for way in (-1, 1)])
    ribs = [slab('rib', [(184, 40.6, 2), (324, 40.6, 2), (324, 45, 2), (184, 45, 2)], *sorted((way * 16.8, way * 19.2)), FRAME, 1, 2) for way in (-1, 1)]
    gas = lathe('gas', [(174, 9), (380, 9), (381, 7.4), (396, 7.4), (397, 8.6), (408, 8.6), (409, 5), (424, 5), (425, 4)], TUBE, z=GAS, sides=36)
    pipe = lathe('barrel', [(320, 10.4), (400, 9.6), (470, 8.6), (471, 10.6), *[(x + a, b) for x in (475, 480, 485) for a, b in ((0, 10.6), (0.3, 9.6), (1.6, 9.6), (1.9, 10.6))], (488, 10.6), (MUZZLE - 1, 9.6), (MUZZLE, 8.4)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(430, 4.3), (MUZZLE - 2, 4.3), (MUZZLE + 1, 6)], DARK, z=BORE, sides=26))
    port = slab('port', [(394, 34, 3), (420, 34, 3), (420, 62, 4), (414, 78, 4), (398, 78, 4), (394, 62, 2)], -9.6, 9.6, DARK, 2, 3)
    base = slab('base', [(434, 34, 3), (460, 34, 3), (460, 56, 3), (453, 62), (452, 84, 2), (440, 84, 2), (439, 62), (434, 56, 3)], -8, 8, DARK, 1.6, 2)
    cut(base, slab('window', [(443, 62, 2), (449, 62, 2), (449, 76, 2), (443, 76, 2)], -12, 12, DARK, 0))
    hood = lathe('hood', [(437, 8.8), (438, 9.8), (455, 9.8), (456, 8.8)], DARK, z=88, sides=40)
    cut(hood, lathe('hollow', [(420, 8), (470, 8)], DARK, z=88, sides=36))
    post = slab('post', [(445, 80), (449, 80), (448, 89), (446, 89)], -1.1, 1.1, DARK, 0.2)
    rod = lathe('rod', [(326, 2.4), (478, 2.4), (480, 3.4), (488, 3.4)], BRIGHT, z=30, sides=16)
    return [guard, *ribs, gas, pipe, port, base, hood, post, rod]


def sights():
    base = slab('base', [(80, 74), (150, 74), (150, 82, 2), (140, 86, 4), (120, 85, 6), (92, 80, 6), (80, 80, 2)], -9, 9, DARK, 1.2, 2)
    leaf = slab('leaf', [(86, 82), (146, 88), (146, 90.4, 1), (86, 85, 1)], -5.6, 5.6, DARK, 0.6, 2)
    blade = slab('blade', [(84, 81), (88, 81), (88, 91, 1), (84, 91, 1)], -8, 8, DARK, 0.6, 2)
    cut(blade, slab('notch', [(76, 88), (96, 88), (96, 95), (76, 95)], -1.7, 1.7, DARK, 0))
    slide = slab('slide', [(112, 81, 1), (122, 82, 1), (122, 90.4, 2), (112, 89.4, 2)], -11, 11, DARK, 1, 2)
    return [base, leaf, blade, slide]


def action():
    body = slab('bolt', [(74, 52, 2), (138, 52, 2), (138, 70, 3), (74, 70, 3)], -10.4, 9, BRIGHT, 2, 3)
    stem = lathe('stem', [(8, 4), (30, 4)], BRIGHT, z=64, axis='Y', at=108, sides=20)
    knob = lathe('knob', [(28, 4.2), (29, 6), (41, 6.6), (43, 5.8), (44, 4)], BRIGHT, z=64, axis='Y', at=108, sides=30)
    return [body, stem, knob]


def trigger():
    return [slab('blade', [(28, 13, 3), (40, 13, 3), (43, 2, 6), (40, -8, 8), (44, -18, 2), (41.4, -19, 1), (35, -8, 8), (36, 2, 6), (29, 8, 4)], -3.6, 3.6, DARK, 1.3, 2)]


def bent(along, far):
    angle = along / BEND
    return 108 + BEND - (BEND - far) * math.cos(angle), 26 - (BEND - far) * math.sin(angle)


def magazine():
    mesh, rings = bmesh.new(), []
    ribs = (-0.45, 0.1, 0.6)
    ways = [-1, -0.92, -0.8, *[w for rib in ribs for w in (rib - 0.13, rib - 0.09, rib + 0.09, rib + 0.13)], 0.84, 0.94, 1]
    for along in [0, 20, 50, 54, *[54 + 130 * i / 14 for i in range(1, 15)], 189, ARC + 8]:
        lift = 1 if 53 < along < 187 else 0
        ring = []
        for face in (1, -1):
            for way in ways if face == 1 else ways[::-1]:
                near = min(abs(way - rib) for rib in ribs) < 0.1
                wide = 11 - (2.4 if abs(way) == 1 else 0.7 if abs(way) > 0.9 else 0) + (1.3 if near else 0) * lift
                x, z = bent(along, way * 22)
                ring.append((x, face * wide, z))
        rings.append(ring)
    bridge(mesh, rings)
    body = place('magbody', mesh, TIN)
    cut(body, slab('mouth', [(90, 40), (126, 40), (126, 14), (90, 14)], -7.6, 7.6, DARK, 0))
    floor = slab('floor', [bent(ARC + 6, -25), bent(ARC + 6, 25), bent(ARC + 11, 25), bent(ARC + 11, -25)], -13, 13, TIN, 1, 2)
    return [body, floor]


made = {'body': [*receiver(), *lower(), *stock(), *front(), *sights()], 'action': action(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*light(108, 3, 23, BRASS, COPPER), *light(108, -3, 17, BRASS, COPPER)]}
marks = {
    'finger': (38 * MM, 0, -6 * MM), 'rightGrip': (-14 * MM, 0, -20 * MM), 'magazine': (108 * MM, 0, -10 * MM), 'leftGrip': (250 * MM, 0, 22 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (104 * MM, -19 * MM, 62 * MM), 'sights': (86 * MM, 0, 90 * MM), 'pull': (108 * MM, 56 * MM, 64 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 60 * MM, 'pull': 'L'}
work('stg44', made, paints, marks, notes, {'trigger': (34 * MM, 0, 18 * MM)}, {'rounds': 0.6, 'action': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)})
