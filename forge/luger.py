import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import timber
from paint import enamel, etched, plain, steel
from shapes import MM, block, cut, lathe, run, slab, strap
from sidearm import both, checkered, slotted, stack
from smithy import work

BORE = 46
MUZZLE = 154
REAR, KNEE, FRONT = -46, -7, 32
LEAN = 0.44

pack.clear()
left = etched('left', [('S/42', 44, 26.4, 4.2), ('7419', 18, 40, 4)], (6, 20), (60, 48), 1, 20)
right = etched('right', [('7419 p', 20, 41, 4.2)], (0, 34), (44, 48), -1, 20)
shell = enamel('shell', (0.062, 0.07, 0.088), rough=0.24, wear=1.7, ridge=1.6, marks=(left, right))
frame_ = enamel('frame', (0.066, 0.073, 0.09), rough=0.27, wear=1.8, ridge=1.6, marks=(left,))
barrel_ = enamel('barrel', (0.06, 0.068, 0.086), rough=0.22, wear=1.3, ridge=1.6)
straw = steel('straw', (0.30, 0.165, 0.055), bare=(0.42, 0.27, 0.12), rough=0.27, wear=0.9, warm=(0.22, 0.12, 0.05))
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.58, 0.57, 0.55), rough=0.24, wear=0.7, warm=(0.27, 0.25, 0.22))
wood = timber('wood', (0.23, 0.095, 0.036), (0.095, 0.034, 0.014), axis='z', gloss=0.36, wear=1.0)
check = checkered('check', (0.165, 0.068, 0.027), rough=0.44, pitch=1.4)
knurl = checkered('knurl', (0.066, 0.073, 0.09), rough=0.3, pitch=1.2)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, frame_, barrel_, straw, bright, wood, check, knurl, inside, brass, copper]
SHELL, FRAME, BARREL, STRAW, BRIGHT, WOOD, CHECK, KNURL, INSIDE, BRASS, COPPER = (paint.material for paint in paints)


def frame():
    line = [(-55, 35), (-55, 27, 3), (-62, 21, 3), (-59, 14, 6), (-52, 2, 10), (-60, -28, 14), (-72, -58, 10), (-86, -91, 3), (-41, -99, 3), (-21, -52, 8), (-2, -8, 7), (6, 6, 6), (12, 12, 3), (66, 12, 4), (74, 22, 4), (74, 35)]
    body = slab('frame', line, -10.4, 10.4, FRAME, 2.6, 4, 7)
    cut(body, slab('well', [(-66, -72), (-80, -104), (-46, -104), (-30, -72)], -8.4, 8.4, INSIDE, 0))
    cut(body, slab('window', [(26, 20), (26, 2), (46, 2), (46, 20)], -4.4, 4.4, INSIDE, 0))
    cut(body, *[slab('line', [(-46, 33.6), (72, 33.6), (72, 34.4), (-46, 34.4)], *sorted((way * 9.8, way * 14)), INSIDE, 0) for way in (-1, 1)])
    bow = strap('bow', [(5, 9), (7, -4, 9), (20, -17, 12), (44, -18.6, 12), (60, -8, 10), (63, 14)], 9, 3, FRAME, bevel=1.1, curve=9)
    plate = slab('plate', [(10, 20, 4), (22, 17, 4), (54, 18, 4), (60, 24, 4), (60, 36, 2), (10, 36, 2)], 9.4, 12.2, FRAME, 1, 2, 6)
    latch = lathe('latch', [(-11.4, 4.4), (11, 4.4), (13, 4.2), (13.6, 3.4)], STRAW, z=28, axis='Y', at=66, sides=28)
    arm = slab('arm', [(62.6, 24.6, 2), (69.4, 24.6, 2), (70, 38, 3), (63.4, 38, 3)], 11, 13.8, STRAW, 0.9, 2)
    lug = slab('lug', [(-80, -72, 2), (-72, -72, 2), (-76, -86, 2), (-84, -86, 2)], -3, 3, FRAME, 1, 2)
    return [body, bow, plate, latch, arm, lug]


def fork():
    body = run('fork', both([(11, 34), (11, 55, 3.4), (8.6, 57.6, 1.6), (6, 57.6)]), -53, 52, SHELL, 1.3, 3)
    cut(body, slab('trough', [(-44, 36.6), (43, 36.6), (43, 70), (-44, 70)], -7.6, 7.6, INSIDE, 0))
    cut(body, slab('rear', [(-60, 48), (-44, 52, 3), (-40, 70), (-60, 70)], -20, 20, SHELL, 0, 1, 5))
    cut(body, *[slab('scoop', [(-18, 50, 6), (6, 50, 6), (6, 70), (-18, 70)], *sorted((way * 7, way * 20)), SHELL, 0, 1, 7) for way in (-1, 1)])
    cut(body, *[slab('flat', [(-38, 38, 1), (-22, 38, 1), (-22, 38.8, 1), (-38, 38.8, 1)], *sorted((way * 10.6, way * 14)), INSIDE, 0) for way in (-1, 1)])
    pin = lathe('pin', [(-11.6, 2.4), (-11.2, 3.2), (11.2, 3.2), (11.6, 2.4)], BRIGHT, z=BORE, axis='Y', at=REAR, sides=22)
    ring = lathe('ring', [(40, 11.4), (52, 11.6), (54, 11.6), (54.6, 11)], SHELL, z=BORE, sides=56)
    cut(ring, lathe('chamber', [(30, 7.4), (49, 7.4)], INSIDE, z=BORE, sides=36), slab('open', [(30, 46), (45, 46), (45, 70), (30, 70)], -7.6, 7.6, INSIDE, 0))
    return [body, pin, ring]


def barrel():
    pipe = lathe('barrel', [(53, 9.4), (54.6, 10.6), (59, 10.6), (62, 9.4), (80, 8.6), (110, 7.8), (138, 7.3), (138.6, 8.4), (150, 8.4), (151, 7.6), (MUZZLE - 0.8, 7.5), (MUZZLE, 6.4)], BARREL, z=BORE, sides=52)
    cut(pipe, lathe('bore', [(100, 4.5), (MUZZLE - 2, 4.5), (MUZZLE + 0.6, 5.8)], INSIDE, z=BORE, sides=36))
    for k in range(6):
        turn = math.tau * k / 6
        cut(pipe, lathe('groove', [(110, 0.8), (160, 0.8)], INSIDE, y=math.cos(turn) * 4.6, z=BORE + math.sin(turn) * 4.6, sides=8))
    base = slab('base', [(139, 52), (150, 52), (150, 55.4, 1), (139, 55.4, 1)], -4.6, 4.6, BARREL, 0.8, 2)
    blade = slab('sight', [(140, 55), (149, 55), (146.4, 64, 0.8), (142.4, 64, 0.6)], -1.3, 1.3, BARREL, 0.3, 2)
    return [pipe, base, blade]


def panels():
    made = []
    line = [(-46, 24, 5), (-47, 2, 10), (-56, -28, 14), (-70, -62, 10), (-81, -88, 3), (-44, -95, 3), (-26, -54, 8), (-8, -10, 8), (-8, 14, 6), (-20, 24, 5)]
    for way in (-1, 1):
        spread = lambda a, b: sorted((way * a, way * b))
        made.append(slab('panel', line, *spread(9.4, 14.6), WOOD, 2.4, 3, 7))
        face = slab('face', [(-42, 18, 4), (-43, 0, 9), (-52, -29, 13), (-66, -62, 9), (-75, -83.4, 2), (-47.4, -89, 2), (-30, -53, 8), (-12.6, -10, 8), (-12.6, 11, 5), (-22, 19, 4)], *spread(12, 15.6), CHECK, 1.3, 2, 7)
        cut(face, lathe('bare', [(way * 8, 5.4), (way * 22, 5.4)], WOOD, z=-74, axis='Y', at=-58, sides=30))
        made += [face, slotted(-58, -74, way, 13.4, 3.4, BRIGHT, INSIDE, 1.4, 0.5 * way)]
    return made


def controls():
    lever = slab('lever', [(-50, 30, 3), (-42, 31, 3), (-41, 12, 2), (-46, 11, 2)], 11.6, 14.4, STRAW, 1, 2)
    thumb = slab('thumb', [(-53, 36, 2), (-43, 36, 2), (-42, 27.6, 2), (-52, 27.6, 2)], 11.4, 17, STRAW, 1.3, 3)
    cut(thumb, *[slab('line', [(-60, z), (-30, z), (-30, z + 0.7), (-60, z + 0.7)], 16.2, 20, INSIDE, 0) for z in (29.2, 30.9, 32.6, 34.2)])
    catch = lathe('catch', [(10, 4.4), (14.6, 4.4), (15.6, 3.4)], STRAW, z=2, axis='Y', at=-3, sides=30)
    cut(catch, *[lathe('ring', [(15, r), (17, r)], INSIDE, z=2, axis='Y', at=-3, sides=26) for r in (1.2,)])
    pins = [lathe('pin', [(-10.9, 1.5), (-10.6, 2), (10.6, 2), (10.9, 1.5)], BRIGHT, z=z, axis='Y', at=x, sides=16) for x, z in ((2, 17), (54, 15))]
    return [lever, thumb, catch, *pins]


def rear():
    link = slab('link', [(REAR - 6, 41, 4), (REAR - 6, 50, 4), (REAR + 2, 57.4, 4), (KNEE - 12, 56, 4), (KNEE + 5, 51.4, 4), (KNEE + 5, 41, 4), (KNEE - 14, 38, 4), (REAR + 8, 38, 4)], -7.1, 7.1, SHELL, 1, 3, 6)
    ramp = slab('ramp', [(REAR - 3, 54), (REAR + 14, 54), (REAR + 12, 58, 2), (REAR + 5, 63.6, 1), (REAR + 1, 63.6, 1), (REAR - 1, 58, 2)], -6.4, 6.4, SHELL, 0.7, 2, 5)
    cut(ramp, slab('notch', [(REAR - 9, 60.6), (REAR + 14, 60.6), (REAR + 14, 70), (REAR - 9, 70)], -1.7, 1.7, INSIDE, 0))
    axle = lathe('axle', [(-13, 4.6), (13, 4.6)], SHELL, z=BORE + 1, axis='Y', at=KNEE - 5, sides=28)
    made = [link, ramp, axle]
    for way in (-1, 1):
        rows = [(11.4, 8.4), (12, 10.2), (13, 10.6), (13.4, 10.2), (13.8, 10.2), (14.2, 10.6), (17.6, 10.6), (18.4, 9.8)]
        made.append(lathe('knob', [(way * a, b) for a, b in rows], KNURL, z=BORE + 2, axis='Y', at=KNEE - 5, sides=52))
        dish = lathe('dish', [(way * 18, 7), (way * 18.9, 6.6), (way * 18.9, 5.4), (way * 18.2, 5), (way * 18.2, 0.5)], SHELL, z=BORE + 2, axis='Y', at=KNEE - 5, sides=40)
        made.append(dish)
        for k in range(26):
            turn = math.tau * k / 26
            cut(made[-2], lathe('tooth', [(way * 14.4, 0.7), (way * 17.6, 0.7)], INSIDE, z=BORE + 2 + math.sin(turn) * 10.8, axis='Y', at=KNEE - 5 + math.cos(turn) * 10.8, sides=6))
    return made


def link():
    body = slab('front', [(KNEE - 5, 42, 4), (KNEE - 5, 50, 4), (KNEE + 4, 55.6, 4), (FRONT - 8, 55.6, 4), (FRONT + 5, 50, 4), (FRONT + 5, 42, 4), (FRONT - 6, 40, 3), (KNEE + 6, 40, 3)], -4.4, 4.4, SHELL, 1, 3, 6)
    cut(body, slab('dish', [(KNEE + 8, 54.8, 1), (FRONT - 12, 54.8, 1), (FRONT - 12, 60), (KNEE + 8, 60)], -2.2, 2.2, INSIDE, 0))
    pin = lathe('pin', [(-6.8, 2.6), (6.8, 2.6)], BRIGHT, z=BORE, axis='Y', at=KNEE, sides=22)
    return [body, pin]


def bolt():
    body = run('bolt', both([(7, 38), (7, 52, 3), (4.4, 55.4, 2)]), 2, 48, BRIGHT, 0.8, 2)
    cut(body, slab('slot', [(-10, 36), (39, 36), (39, 60), (-10, 60)], -4.9, 4.9, INSIDE, 0))
    claw = slab('claw', [(28, 53.6, 1), (47.6, 54.4, 1), (47.6, 57, 1), (30, 56.4, 1)], -2.2, 2.2, STRAW, 0.5, 2)
    pin = lathe('pin', [(-7.4, 2.6), (7.4, 2.6)], BRIGHT, z=BORE, axis='Y', at=FRONT, sides=22)
    return [body, claw, pin]


def trigger():
    return [slab('trigger', [(28, 18, 1), (38, 18, 1), (39.6, 8, 7), (37.4, -2, 7), (42, -11.6, 1.4), (39, -13, 1), (32.4, -3, 8), (32, 8, 6)], -3.7, 3.7, STRAW, 1.2, 3)]


def magazine():
    box = slab('box', [(-36, 28), (-46, 0), (-82, -92), (-48, -100), (-14, -4), (-4, 24), (-12, 30)], -7.6, 7.6, BRIGHT, 1.8, 3)
    cut(box, slab('mouth', [(-30, 16), (-10, 10), (-2, 40), (-30, 40)], -5.4, 5.4, INSIDE, 0))
    foot = slab('foot', [(-88, -90, 3), (-90, -103, 3), (-84, -108, 3), (-46, -110, 3), (-41, -104, 3), (-41, -98, 2)], -10, 10, WOOD, 2, 3, 6)
    rings = []
    for way in (-1, 1):
        rings.append(lathe('ring', [(way * 9.4, 6.6), (way * 11.4, 6.6), (way * 11.8, 6), (way * 11.8, 4.8), (way * 11, 4.4), (way * 11, 0.4)], WOOD, z=-101.6, axis='Y', at=-66, sides=34))
    return [box, foot, *rings]


made = {
    'body': [*frame(), *fork(), *barrel(), *panels(), *controls()], 'action': rear(), 'link': link(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(),
    'rounds': stack((-31, 0), (-19, 24), LEAN, 3, 5, BRASS, COPPER, split=1.4, scale=0.92, long=0.88),
}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (30 * MM, 0, 58 * MM), 'sights': (-43 * MM, 0, 63.6 * MM), 'pull': (-31 * MM, 0, 100 * MM), 'rightGrip': (-50.1 * MM, -29.6 * MM, -28 * MM), 'finger': (44 * MM, -1 * MM, 3 * MM), 'magazine': (-30 * MM, 0, 0)}
notes = {'style': 'toggle', 'long': False, 'low': True, 'stroke': 40 * MM, 'pull': 'over'}
pivots = {'trigger': (34 * MM, 0, 17 * MM), 'action': (REAR * MM, 0, BORE * MM), 'link': (KNEE * MM, 0, BORE * MM)}
facts = {'poses': {'pull': {'at': [0, 100, -31], 'along': [-1, -0.1, 0.25], 'across': [-0.2, 0, -1]}, 'back': {'at': [0, 104, -40], 'along': [-1, -0.1, 0.25], 'across': [-0.2, 0, -1]}}}
work('luger', made, paints, marks, notes, pivots, {'mag': 0.7, 'rounds': 0.6, 'body': 1, 'action': 1.3, 'link': 1.1, 'bolt': 0.9}, {'trigger': ('body',), 'body': ('trigger', 'action', 'link', 'bolt'), 'action': ('body',), 'link': ('action', 'body'), 'bolt': (), 'mag': ('rounds',), 'rounds': ('mag',)}, facts)
