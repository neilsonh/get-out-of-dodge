import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import light
from shapes import MM, block, bridge, cut, lathe, loft, place, rivet, slab, strap
from smithy import work

BORE = 44
GLASS = 106
MUZZLE = 490
BEND, ARC = 420, 150

pack.clear()
left = etched('left', [('A1', -46, 47.6, 4.6), ('5.56 x 45', -14, 47.6, 4.2), ('B 24816', 28, 47.6, 4.2)], (-64, 43), (60, 52), 1)
hull_ = polymer('hull', (0.07, 0.082, 0.049), rough=0.52, grain=0.55, wear=0.9)
black = polymer('black', (0.034, 0.034, 0.035), rough=0.5, grain=0.4, wear=0.7)
frame = enamel('frame', (0.056, 0.057, 0.059), rough=0.4, wear=1.0, marks=(left,))
dark = steel('dark', (0.074, 0.074, 0.075), rough=0.4, wear=0.9)
tube = steel('tube', (0.09, 0.09, 0.091), rough=0.36, wear=0.8, soft=0.4)
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.26, wear=0.6, warm=(0.27, 0.25, 0.22))
smoke = polymer('smoke', (0.075, 0.062, 0.04), rough=0.2, grain=0.1, wear=0.5)
matte = plain('matte', (0.008, 0.008, 0.009), 0.9, 0.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [hull_, black, frame, dark, tube, bright, smoke, matte, brass, copper]
HULL, BLACK, FRAME, DARK, TUBE, BRIGHT, SMOKE, MATTE, BRASS, COPPER = (paint.material for paint in paints)


def hull():
    side = [(-336, 50, 7), (-336, -58, 9), (-318, -64, 8), (-206, -50, 10), (-190, -32, 8), (-164, -26, 6), (-92, -20, 6), (-80, -4, 8), (-34, -4, 6), (0, 2, 4), (74, 6, 6), (100, 16, 8), (108, 30, 6), (104, 42, 3), (-60, 42, 5), (-78, 58, 9), (-316, 58, 9)]
    body = slab('hull', side, -21, 21, HULL, 5.5, 5)
    cut(body, slab('port', [(-208, 12, 4), (-138, 12, 4), (-138, 36, 4), (-208, 36, 4)], -30, -9, DARK, 0), block('mouth', (-152, -104), (-12, 12), (-50, 20), DARK, 0), block('slot', (16, 46), (-4.6, 4.6), (-10, 18), DARK, 0))
    for way in (-1, 1):
        low, high = sorted((way * 19.4, way * 28))
        cut(body, slab('panel', [(-322, 36, 5), (-322, -40, 7), (-226, -30, 7), (-226, 36, 5)], low, high, HULL, 0))
        cut(body, block('seam', (-326, 98), sorted((way * 20.2, way * 28)), (44 if way == 1 else 45, 45 if way == 1 else 46), DARK, 0))
    ribs = [slab('rib', [(x, -28 - (x + 312) * -0.05, 2), (x + 5, -28, 2), (x + 5, 30, 2), (x, 30, 2)], *sorted((way * 18.6, way * 20.8)), HULL, 1, 2) for x in range(-312, -234, 14) for way in (-1, 1)]
    cover = slab('cover', [(-206, 14, 4), (-140, 14, 4), (-140, 34, 4), (-206, 34, 4)], 19.6, 22.8, BLACK, 1.4, 3)
    pad = slab('pad', [(-334, 54, 6), (-334, -60, 7), (-345, -58, 7), (-345, 52, 7)], -20.6, 20.6, BLACK, 3, 3)
    cut(pad, *[block('line', (-348, -343.4), (-30, 30), (z, z + 1.6), BLACK, 0) for z in range(-50, 50, 7)])
    catch = slab('catch', [(-170, -22, 3), (-158, -22, 3), (-157, -44, 4), (-166, -46, 4)], -8, 8, BLACK, 1.8, 3)
    safety = lathe('safety', [(-25, 5), (-24, 6), (24, 6), (25, 5)], BLACK, z=12, axis='Y', at=-6, sides=30)
    pins = [rivet('pin', x, z, way, 20.4, 3.4, DARK, 1) for way in (-1, 1) for x, z in ((86, 26), (-70, 14))]
    sling = strap('sling', [(-300, -56), (-306, -76, 7), (-282, -76, 7), (-288, -54)], 20, 3.4, DARK, bevel=1)
    return [body, *ribs, cover, pad, catch, safety, *pins, sling]


def grip():
    rows = [(6, -8, 15, 25, 3.2), (-6, -8.6, 15.6, 24, 3), (-24, -13, 15.4, 21.4, 2.6), (-52, -20, 15.8, 20.8, 2.5), (-80, -27, 16, 21.4, 2.6), (-98, -31, 15.6, 22, 2.8), (-104, -32, 13, 19.6, 2.8)]
    body = loft('grip', rows, HULL, 40, 4, across='Z')
    cut(body, *[slab('line', [(-46 - i * 2, -26 - i * 8), (4 - i * 2, -26 - i * 8), (4 - i * 2, -24.4 - i * 8), (-46 - i * 2, -24.4 - i * 8)], *sorted((way * 14.8, way * 24)), HULL, 0) for i in range(8) for way in (-1, 1)])
    guard = strap('guard', [(62, 6), (90, -14, 16), (96, -56, 22), (70, -92, 24), (16, -107, 20), (-36, -100)], 19, 6, HULL, bevel=2.4, curve=9)
    return [body, guard]


def front():
    bar = slab('bar', [(-72, 40), (-72, 58, 4), (-60, 66, 4), (92, 66, 4), (106, 58, 4), (106, 34, 3), (60, 34)], -14, 14, FRAME, 2, 3)
    cut(bar, slab('track', [(-20, 53, 2), (96, 53, 2), (96, 59.4, 2), (-20, 59.4, 2)], 8, 24, DARK, 0))
    cut(bar, *[slab('dish', [(66, 40, 3), (98, 40, 3), (98, 49, 3), (66, 49, 3)], *sorted((way * 13, way * 20)), FRAME, 0) for way in (-1, 1)])
    collar = lathe('collar', [(104, 14), (105, 15.4), (120, 15.4), (121, 13)], DARK, z=BORE, sides=44)
    fluted = lathe('nut', [(121, 12), (122, 13.6), (138, 13.6), (139, 12)], DARK, z=BORE, sides=10)
    lines = [(138, 11), (168, 11), *[(x + a, r) for x in range(200, 300, 10) for a, r in ((0, 10.6), (0.4, 9), (4, 9), (4.4, 10.6))], (310, 9.8), (446, 8.4), (447, 10.6), (453, 10.6), (454, 11.2), (MUZZLE - 2, 11.2), (MUZZLE, 9.8)]
    pipe = lathe('barrel', lines, TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(456, 7), (MUZZLE - 3, 7), (MUZZLE + 1, 8.6)], DARK, z=BORE, sides=30))
    prongs = []
    for i in range(3):
        turn = math.tau * (i + 0.75) / 3
        prongs.append(lathe('slot', [(462, 2.2), (MUZZLE + 6, 2.2)], DARK, y=math.cos(turn) * 10, z=BORE + math.sin(turn) * 10, sides=12))
    cut(pipe, *prongs)
    gas = lathe('gas', [(104, 7.4), (180, 7.4), (181, 9), (206, 9), (207, 6.6), (214, 6.6), (215, 5)], TUBE, z=62, sides=32)
    clamp = slab('clamp', [(160, 30, 4), (196, 30, 4), (196, 64, 5), (188, 72, 4), (168, 72, 4), (160, 64, 5)], -12.4, 12.4, DARK, 2.4, 3)
    root = loft('root', [(34, 172, 13, 15, 3), (22, 172, 14.6, 16.4, 3), (14, 172, 14.6, 16.4, 3)], DARK, 40, 3, across='Z')
    rows = [(18, 172, 13, 15, 2.8), (12, 172, 15.6, 17.6, 2.6), (-10, 172, 14.8, 16.6, 2.4), (-40, 172, 15.4, 17, 2.4), (-62, 172, 16.2, 18, 2.4), (-72, 172, 15.6, 17.4, 2.5), (-76, 172, 12.4, 14, 2.5)]
    fore = loft('fore', rows, HULL, 40, 4, across='Z')
    cut(fore, *[slab('line', [(140, z), (204, z), (204, z + 1.8), (140, z + 1.8)], *sorted((way * 13.6, way * 26)), HULL, 0) for z in range(-56, 8, 9) for way in (-1, 1)])
    return [bar, collar, fluted, pipe, gas, clamp, root, fore]


def optic():
    line = [(-66, 18.8), (-65, 20.6), (-52, 20.6), (-46, 18), (66, 18), (78, 20.8), (106, 20.8), (107, 19.2)]
    body = lathe('optic', line, FRAME, z=GLASS, sides=60)
    cut(body, lathe('through', [(-80, 19), (-64, 18.6), (-54, 16.6), (84, 16.6), (96, 18.6), (120, 19)], MATTE, z=GLASS, sides=60))
    feet = []
    for x in (-34, 70):
        foot = slab('foot', [(x - 14, 62, 2), (x + 14, 62, 2), (x + 9, 74, 5), (x + 9, 89), (x - 9, 89), (x - 9, 74, 5)], -9, 9, FRAME, 2.2, 3)
        feet.append(foot)
    arch = slab('arch', [(-26, 84, 5), (62, 84, 5), (62, 89), (-26, 89)], -6.4, 6.4, FRAME, 1.8, 2)
    rib = slab('rib', [(-40, 123.2, 1), (62, 123.2, 1), (58, 127, 2), (-36, 127, 2)], -4.6, 4.6, FRAME, 1.2, 2)
    post = slab('post', [(50, 125), (56, 125), (54, 132, 1), (51, 132, 1)], -1.4, 1.4, DARK, 0.3, 1)
    knobs = [lathe('knob', [(17, 8), (18, 8), (22, 8), (23, 7)], DARK, z=GLASS, axis='Y', at=26, sides=20), lathe('knob', [(-23, 7), (-22, 8), (-18, 8), (-17, 8)], DARK, z=GLASS, axis='Y', at=26, sides=20)]
    return [body, *feet, arch, rib, post, *knobs]


def handle():
    slide = slab('slide', [(72, 52, 1), (98, 52, 1), (98, 60.4, 1), (72, 60.4, 1)], 11, 16, BRIGHT, 0.8, 2)
    arm = slab('arm', [(78, 53, 1.6), (90, 53, 1.6), (90, 59.4, 1.6), (78, 59.4, 1.6)], 14, 26, DARK, 1, 2)
    knob = lathe('knob', [(24, 5.4), (25, 7), (38, 7.4), (40, 6.4), (41, 4)], BLACK, z=56, axis='Y', at=84, sides=30)
    return [slide, arm, knob]


def bolt():
    body = slab('bolt', [(-216, 11, 2), (-132, 11, 2), (-132, 37, 4), (-216, 37, 4)], -14, 8, BRIGHT, 2.6, 3)
    claw = slab('claw', [(-166, 22, 1), (-133, 22, 1), (-133, 28, 1), (-166, 28, 1)], -15.4, -12, DARK, 0.7, 2)
    return [body, claw]


def trigger():
    return [slab('blade', [(18, 13, 3), (40, 13, 3), (42, 0, 7), (37, -12, 10), (41, -26, 3), (36, -28, 2), (29, -12, 8), (29, 0, 6), (19, 6, 4)], -5, 5, BLACK, 2, 3)]


def bent(along, far):
    angle = along / BEND
    return -128 + BEND - (BEND - far) * math.cos(angle), 10 - (BEND - far) * math.sin(angle)


def magazine():
    mesh, rings = bmesh.new(), []
    ribs = (-0.5, 0, 0.5)
    ways = [-1, -0.92, -0.8, *[w for rib in ribs for w in (rib - 0.14, rib - 0.09, rib + 0.09, rib + 0.14)], 0.8, 0.92, 1]
    for along in [0, 20, 42, 45, *[45 + 90 * i / 12 for i in range(1, 13)], 139, ARC]:
        lift = 1 if 44 < along < 136 else 0
        ring = []
        for face in (1, -1):
            for way in ways if face == 1 else ways[::-1]:
                near = min(abs(way - rib) for rib in ribs) < 0.1
                wide = 11.4 - (2.4 if abs(way) == 1 else 0.7 if abs(way) > 0.9 else 0) + (1.2 if near else 0) * lift
                x, z = bent(along, way * 22)
                ring.append((x, face * wide, z))
        rings.append(ring)
    bridge(mesh, rings)
    body = place('magbody', mesh, SMOKE)
    cut(body, slab('mouth', [(-146, 24), (-110, 24), (-110, -4), (-146, -4)], -7.6, 7.6, DARK, 0))
    floor = slab('floor', [bent(ARC - 2, -25), bent(ARC - 2, 25), bent(ARC + 5, 25), bent(ARC + 5, -25)], -13.4, 13.4, BLACK, 1.6, 2)
    return [body, floor]


made = {'body': [*hull(), *grip(), *front(), *optic()], 'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*light(-128, 3, 8, BRASS, COPPER), *light(-128, -3, 2, BRASS, COPPER)]}
marks = {
    'finger': (33 * MM, 0, -11 * MM), 'rightGrip': (-14 * MM, 0, -22 * MM), 'magazine': (-128 * MM, 0, -20 * MM), 'leftGrip': (172 * MM, 0, -14 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (-170 * MM, -26 * MM, 26 * MM), 'sights': (0, 0, GLASS * MM), 'pull': (84 * MM, 50 * MM, 56 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 50 * MM, 'pull': 'L'}
facts = {'upright': True, 'dot': [GLASS, -54, 84, 16.5]}
work('aug', made, paints, marks, notes, {'trigger': (28 * MM, 0, 18 * MM)}, {'rounds': 0.6, 'action': 0.8, 'bolt': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'bolt': (), 'mag': (), 'rounds': ('mag',)}, facts)
