import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import rifle
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 48
MUZZLE = 730
SIGHT = 92

pack.clear()
left = etched('left', [('7.62 mm', 32, 47, 5), ('FAL 50.00', 32, 39, 5), ('No. 1286304', 32, 31, 4.4)], (-34, 24), (110, 36), 1)
frame = steel('frame', (0.135, 0.137, 0.137), rough=0.42, wear=1.2, warm=(0.14, 0.13, 0.115), marks=(left,))
dark = steel('dark', (0.075, 0.075, 0.076), rough=0.36, wear=1.2)
tube = steel('tube', (0.092, 0.093, 0.096), rough=0.34, wear=0.9, soft=0.4)
bright = steel('bright', (0.37, 0.365, 0.355), bare=(0.55, 0.54, 0.52), rough=0.26, wear=0.6, warm=(0.25, 0.23, 0.2))
tin = steel('tin', (0.108, 0.11, 0.11), rough=0.42, wear=1.5, warm=(0.15, 0.14, 0.125), grime=0.8)
olive = polymer('olive', (0.06, 0.063, 0.034), rough=0.5, grain=1.2, wear=1.2, dust=0.5)
rubber = polymer('rubber', (0.024, 0.024, 0.023), rough=0.74, grain=0.7, wear=0.5)
inside = plain('inside', (0.015, 0.015, 0.015), 0.7, 0.4)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [frame, dark, tube, bright, tin, olive, rubber, inside, brass, copper]
FRAME, DARK, TUBE, BRIGHT, TIN, OLIVE, RUBBER, INSIDE, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    upper = slab('upper', [(-52, 26, 3), (188, 26, 3), (188, 60, 3), (-52, 60, 3)], -17.4, 17.4, FRAME, 1.8, 3)
    cut(upper, block('trough', (-30, 172), (-13.6, 13.6), (30, 70), INSIDE, 0), block('well', (86, 164), (-13.4, 13.4), (10, 60), INSIDE, 0))
    cut(upper, slab('port', [(82, 42, 3), (152, 42, 3), (152, 66), (82, 66)], -30, -8, INSIDE, 0, 1, 5), slab('track', [(44, 51, 2), (160, 51, 2), (160, 57, 2), (44, 57, 2)], 12, 30, INSIDE, 0, 1, 5))
    lid = run('lid', [(-17, 58), (-17, 64, 3), (-11, 70, 5), (11, 70, 5), (17, 64, 3), (17, 58)], -54, 154, FRAME, 1.2, 2, 6)
    cut(lid, run('hollow', [(-14, 40), (-14, 62), (-9, 67), (9, 67), (14, 62), (14, 40)], -48, 180, INSIDE, 0), slab('port', [(82, 40), (152, 40), (152, 65, 3), (82, 65, 3)], -30, -8, INSIDE, 0))
    front = run('front', [(-17.4, 40), (-17.4, 63, 4), (-11, 72, 6), (11, 72, 6), (17.4, 63, 4), (17.4, 40)], 154, 190, FRAME, 1.6, 2, 6)
    lower = slab('lower', [(-64, 56, 4), (-64, 28, 6), (-40, 10, 8), (84, 4, 3), (90, 10, 2), (90, 28, 1), (-30, 28, 2), (-46, 58, 3)], -16, 16, FRAME, 2, 3)
    cut(lower, block('slot', (24, 54), (-4.8, 4.8), (-10, 24), INSIDE, 0))
    lips = slab('lips', [(84, 12, 2), (168, 12, 2), (168, 30, 2), (84, 30, 2)], -18.6, 18.6, FRAME, 2, 2)
    cut(lips, block('well', (87, 165), (-13.6, 13.6), (0, 50), INSIDE, 0))
    bow = strap('bow', [(8, 8), (12, -18, 9), (27, -26, 9), (66, -25, 9), (78, -12, 8), (80, 8)], 13, 3, FRAME, bevel=1, curve=8)
    catch = slab('catch', [(76, 10, 2), (85, 10, 2), (85, -10, 3), (77, -14, 3)], -9, 9, DARK, 1.4, 2)
    hub = lathe('hub', [(15, 7), (18.6, 7), (19.4, 5.6)], DARK, z=17, axis='Y', at=-8, sides=26)
    lever = slab('lever', [(-12, 14, 3), (-6, 12, 3), (16, 7, 2), (18, 12, 2), (-4, 22, 3)], 16.4, 20.4, DARK, 1.2, 2)
    pins = [rivet('pin', x, z, way, 16.2, r, DARK, 1.2) for way in (-1, 1) for x, z, r in ((58, 17, 3.6), (28, 19, 3), (-30, 22, 3))]
    joint = lathe('joint', [(-20, 5), (-19, 6.4), (19, 6.4), (20, 5)], DARK, z=19, axis='Y', at=76, sides=28)
    hold = slab('hold', [(66, 27, 1), (82, 27, 1), (82, 36, 2), (66, 36, 2)], 16.6, 20.6, DARK, 1.1, 2)
    base = slab('sightbase', [(-62, 56), (-22, 66), (-26, 74, 3), (-58, 74, 3)], -9, 9, FRAME, 1.4, 2)
    leaf = slab('leaf', [(-50, 72), (-44, 72), (-44, 98, 5), (-50, 98, 5)], -7, 7, DARK, 0.8, 2, 6)
    cut(leaf, lathe('eye', [(-60, 3.6), (-30, 3.6)], INSIDE, z=SIGHT, sides=30), lathe('dish', [(-52, 5.2), (-48.8, 3.8)], INSIDE, z=SIGHT, sides=30))
    wings = [slab('wing', [(-56, 70), (-36, 70), (-40, 90, 4), (-52, 90, 4)], *sorted((way * 8, way * 10.6)), DARK, 0.8, 2) for way in (-1, 1)]
    return [upper, lid, front, lower, lips, bow, catch, hub, lever, *pins, joint, hold, base, leaf, *wings]


def stock():
    rows = [(-60, 32, 15.4, 25, 4), (-76, 30, 16.6, 25, 3.4), (-110, 24, 18, 25, 2.9), (-160, 14, 19.4, 33, 2.8), (-220, 2, 20.4, 44, 2.9), (-280, -12, 20.8, 56, 3), (-304, -17, 20.8, 60, 3)]
    body = loft('stock', rows, OLIVE, 44, 5)
    pad = loft('pad', [(-303, -17, 20.8, 60, 3), (-318, -18, 21, 60.4, 3), (-321, -18, 18.6, 57.6, 3)], RUBBER, 44, 1)
    cut(pad, *[block('line', (-326, -319.4), (-30, 30), (z, z + 1.8), INSIDE, 0) for z in range(-66, 38, 8)])
    loop = strap('loop', [(-262, -62), (-262, -82, 7), (-234, -76, 7), (-234, -54)], 4, 3.6, DARK, bevel=0.9)
    rows = [(14, -10, 12.6, 22, 3.4), (4, -11, 14, 22, 3), (-16, -15, 14.6, 20.4, 2.6), (-46, -23, 15, 20.4, 2.5), (-76, -31, 15.6, 22, 2.6), (-94, -36, 15.8, 23.4, 2.8), (-100, -37.6, 13.6, 21, 2.8)]
    grip = loft('grip', rows, OLIVE, 40, 4, across='Z')
    cut(grip, *[slab('line', [(-58 - i * 2, -24 - i * 7), (10 - i * 2, -24 - i * 7), (10 - i * 2, -22.4 - i * 7), (-58 - i * 2, -22.4 - i * 7)], *sorted((way * 13.4, way * 24)), OLIVE, 0) for i in range(9) for way in (-1, 1)])
    return [body, pad, loop, grip]


def handguard():
    rows = [(190, 53, 20, 26, 3.6), (200, 53, 22.6, 28.6, 3.4), (300, 53, 22.4, 28, 3.3), (404, 54, 20, 25, 3.3), (412, 54, 18.4, 23.4, 3.3)]
    body = loft('guard', rows, OLIVE, 48, 5)
    slots = []
    for way in (-1, 1):
        slots += [slab('vent', [(x, 63, 3), (x + 22, 63, 3), (x + 22, 69, 3), (x, 69, 3)], *sorted((way * 13, way * 40)), INSIDE, 0, 1, 5) for x in range(224, 390, 34)]
        slots.append(block('seam', (180, 420), sorted((way * 18.6, way * 40)), (52.6, 53.6), INSIDE, 0))
        slots += [block('flute', (212, 396), sorted((way * 21.4, way * 40)), (z, z + 2.4), OLIVE, 0) for z in (34, 40, 46)]
    cut(body, *slots)
    ring = loft('ring', [(186, 53, 20.6, 26, 3.4), (192, 53, 21, 27, 3.4), (194, 53, 20, 26, 3.4)], DARK, 40, 1)
    pivot = lathe('pivot', [(-24.6, 5.4), (-23.6, 7), (23.6, 7), (24.6, 5.4)], DARK, z=66, axis='Y', at=180, sides=28)
    arm = strap('arm', [(180, 66), (150, 34, 12), (92, 32)], 4, 5, DARK, y=-21.6, bevel=1.1, curve=8)
    handle = lathe('handle', [(82, 4), (84, 6.6), (98, 7.4), (150, 7.4), (164, 6.6), (166, 4)], OLIVE, y=-27, z=32, sides=26)
    return [body, ring, pivot, arm, handle]


def barrel():
    pipe = lathe('barrel', [(186, 12), (410, 10), (460, 9.6), (640, 8.8), (652, 8.8)], TUBE, z=BORE, sides=40)
    gas = lathe('gas', [(408, 7.4), (440, 7.4)], TUBE, z=70, sides=28)
    chest = slab('gasblock', [(424, 36, 3), (466, 36, 3), (466, 58, 3), (460, 80, 4), (430, 80, 4), (424, 62, 3)], -10.6, 10.6, DARK, 2.4, 3)
    plug = lathe('plug', [(462, 8), (464, 9.4), (476, 9.4), (478, 7.4)], DARK, z=70, sides=28)
    collar = lathe('collar', [(412, 10), (413, 11.4), (420, 11.4), (421, 10)], DARK, z=70, sides=30)
    cut(collar, *[lathe('nick', [(408, 1.1), (424, 1.1)], INSIDE, y=math.cos(math.tau * k / 16) * 11.6, z=70 + math.sin(math.tau * k / 16) * 11.6, sides=8) for k in range(16)])
    post = lathe('post', [(78, 2.8), (84, 2.6), (84.6, 1.2), (SIGHT, 1.1)], DARK, axis='Z', at=446, sides=16)
    ears = [slab('ear', [(434, 78), (458, 78), (454, 99, 5), (440, 99, 5)], *sorted((way * 7, way * 10)), DARK, 1, 2, 6) for way in (-1, 1)]
    loop = strap('loop', [(432, 38), (432, 24, 6), (454, 24, 6), (454, 38)], 4, 3.6, DARK, bevel=0.9)
    hider = lathe('hider', [(646, 9.4), (647, 11.2), (668, 11.2), (669, 10.4), (674, 10.4), (675, 11.2), (MUZZLE - 2, 11.2), (MUZZLE, 9.8)], DARK, z=BORE, sides=40)
    cut(hider, lathe('bore', [(676, 5), (684, 7.4), (MUZZLE - 2, 8), (MUZZLE + 1, 9.2)], INSIDE, z=BORE, sides=30))
    slots = []
    for i in range(5):
        turn = math.tau * (i + 0.25) / 5
        slots.append(lathe('slot', [(682, 0.8), (686, 2.6), (714, 2.6), (718, 0.8)], INSIDE, y=math.cos(turn) * 10.2, z=BORE + math.sin(turn) * 10.2, sides=14))
    cut(hider, *slots)
    return [pipe, gas, chest, plug, collar, post, *ears, loop, hider]


def cocker():
    slide = slab('slide', [(136, 50.8, 1), (164, 50.8, 1), (164, 57.4, 1), (136, 57.4, 1)], 13, 20, BRIGHT, 0.8, 2)
    stem = lathe('stem', [(18, 4.4), (28, 4.4)], BRIGHT, z=54, axis='Y', at=150, sides=20)
    knob = lathe('knob', [(26, 6), (28, 8), (42, 8.6), (46, 7.6), (47, 5)], DARK, z=54, axis='Y', at=150, sides=30)
    return [slide, stem, knob]


def bolt():
    body = slab('bolt', [(60, 39, 2), (152, 39, 2), (152, 63, 3), (60, 63, 3)], -12.6, 9, BRIGHT, 2.2, 3)
    claw = slab('claw', [(122, 50, 1), (151, 50, 1), (151, 56, 1), (122, 56, 1)], -14, -10, DARK, 0.7, 2)
    return [body, claw]


def trigger():
    return [slab('blade', [(30, 18, 3), (44, 18, 3), (47, 5, 6), (43, -6, 8), (47, -17, 2), (43.6, -18.6, 1), (37, -6, 8), (37.6, 5, 6), (31, 12, 4)], -4.4, 4.4, DARK, 1.5, 2)]


def magazine():
    body = slab('magbody', [(88, 40), (88, -40, 60), (96, -114), (170, -104), (163, -40, 60), (163, 40)], -12.6, 12.6, TIN, 2, 3, 8)
    cut(body, block('mouth', (93, 158), (-9.4, 9.4), (32, 50), INSIDE, 0))
    ribs = [slab('rib', [(x, 0, 2), (x + 5, 0, 2), (x + 6, -50, 40), (x + 13, -100, 2), (x + 8, -101, 2), (x + 1, -50, 40)], *sorted((way * 11.8, way * 14)), TIN, 0.9, 2, 6) for x in (103, 122, 141) for way in (-1, 1)]
    floor = slab('floor', [(94, -118, 2), (172, -107.6, 2), (171.4, -102, 1), (93.4, -112.4, 1)], -14.4, 14.4, TIN, 1.4, 2)
    return [body, *ribs, floor]


made = {'body': [*receiver(), *stock(), *handguard(), *barrel()], 'action': cocker(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*rifle(126, -4, 38, BRASS, COPPER), *rifle(126, 4, 33, BRASS, COPPER)]}
marks = {
    'finger': (52 * MM, 0, -7 * MM), 'rightGrip': (-14 * MM, 0, -20 * MM), 'magazine': (126 * MM, 0, 4 * MM), 'leftGrip': (286 * MM, 0, 25 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (116 * MM, -19 * MM, 54 * MM), 'sights': (-46 * MM, 0, SIGHT * MM), 'pull': (150 * MM, 56 * MM, 54 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 84 * MM, 'pull': 'L'}
work('fal', made, paints, marks, notes, {'trigger': (37 * MM, 0, 17 * MM)}, {'rounds': 0.5, 'action': 0.8, 'bolt': 0.7}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'bolt': (), 'mag': (), 'rounds': ('mag',)})
