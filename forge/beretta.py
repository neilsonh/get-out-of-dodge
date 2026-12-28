import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, steel
from shapes import MM, block, cut, lathe, rivet, run, slab, strap
from sidearm import both, checkered, combed, slotted, stack
from smithy import work

BORE = 46
MUZZLE = 193
LEAN = 0.27

pack.clear()
left = etched('left', [('MOD. 93 R   CAL. 9 PARABELLUM', 72, 39, 4.2)], (26, 34), (118, 44), 1, 20)
right = etched('right', [('K 07319 Z', 60, 39, 4.2)], (36, 34), (84, 44), -1, 20)
low = etched('low', [('K 07319 Z', 112, 23.4, 3.8)], (92, 19), (132, 28), -1, 20)
shell = enamel('shell', (0.08, 0.083, 0.09), rough=0.34, wear=1.7, ridge=1.8, marks=(left, right))
frame_ = enamel('frame', (0.074, 0.077, 0.083), rough=0.4, wear=1.6, ridge=1.8, marks=(low,))
dark = enamel('dark', (0.055, 0.056, 0.06), rough=0.38, wear=1.5, ridge=1.4)
bright = steel('bright', (0.34, 0.337, 0.33), bare=(0.55, 0.54, 0.52), rough=0.27, wear=0.8, warm=(0.25, 0.23, 0.2))
grip_ = checkered('grip', (0.034, 0.033, 0.032), rough=0.52, pitch=1.3)
plain_ = checkered('plain', (0.034, 0.033, 0.032), rough=0.48, deep=0.0)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
red = plain('red', (0.5, 0.03, 0.02), 0.5, 0.0)
white = plain('white', (0.7, 0.7, 0.66), 0.5, 0.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, frame_, dark, bright, grip_, plain_, inside, red, white, brass, copper]
SHELL, FRAME, DARK, BRIGHT, GRIP, PLAIN, INSIDE, RED, WHITE, BRASS, COPPER = (paint.material for paint in paints)


def frame():
    body = slab('frame', [(-46, 31), (-49, 26, 2), (-62, 19, 3), (-52, 11, 5), (-41, 0, 8), (-45, -26, 8), (-58, -60, 10), (-68, -100, 3), (-22, -108, 3), (-6, -46, 8), (11, 1, 6), (18, 8, 3), (74, 7, 3), (80, 11, 2), (140, 14, 2), (142, 31)], -12, 12, FRAME, 3, 4, 6)
    cut(body, slab('well', [(-54.4, -84), (-64, -116), (-28, -116), (-20.6, -84)], -8.8, 8.8, INSIDE, 0))
    cut(body, slab('window', [(26, 20), (26, 2), (48, 2), (48, 20)], -4.8, 4.8, INSIDE, 0))
    cut(body, slab('trough', [(56, 24), (138, 24), (138, 40), (56, 40)], -8, 8, INSIDE, 0), slab('cocked', [(-70, 25), (-38, 25), (-38, 44), (-70, 44)], -4.2, 4.2, INSIDE, 0))
    cut(body, *[slab('line', [(-90, -36 - i * 4.4), (-46.4 - i * 1.3, -35 - i * 4.4), (-46.4 - i * 1.3, -36.3 - i * 4.4), (-90, -37.3 - i * 4.4)], -7, 7, INSIDE, 0) for i in range(13)])
    cut(body, *[slab('line', [(-8.4 - i * 1.15, -50 - i * 4.2), (20, -44 - i * 4.2), (20, -45.3 - i * 4.2), (-8.4 - i * 1.15, -51.3 - i * 4.2)], -7, 7, INSIDE, 0) for i in range(11)])
    bow = strap('bow', [(8, 7), (9, -5, 8), (22, -18.4, 10), (60, -18.4, 10), (76, -9, 5), (77, 11)], 11, 3, FRAME, bevel=1.1, curve=8)
    return [body, bow]


def foregrip():
    leg = strap('leg', [(92, 7), (110, 7.6, 10), (128, 8.6, 10), (141, 8, 6), (149, 3)], 15, 8, DARK, bevel=2, curve=6)
    cut(leg, *[block('line', (x, x + 1.4), (-9, 9), (0, 4.8), INSIDE, 0) for x in range(108, 136, 4)])
    knuckle = slab('knuckle', [(89, 17, 3), (105, 17, 3), (104, 4, 4), (91, 4, 4)], -10.4, 10.4, DARK, 1.6, 3)
    pivot = lathe('pivot', [(-13, 2.6), (-12.4, 4), (12.4, 4), (13, 2.6)], BRIGHT, z=11, axis='Y', at=97, sides=24)
    return [leg, knuckle, pivot]


def panels():
    made = []
    for way in (-1, 1):
        spread = lambda a, b: sorted((way * a, way * b))
        made.append(slab('panel', [(-38, 2, 4), (-41, -26, 5), (-62, -94, 3), (-28, -101, 3), (-10, -44, 5), (5, 0, 5)], *spread(11, 16.2), PLAIN, 2.2, 3, 6))
        face = slab('face', [(-34, -4, 3), (-37.4, -27, 5), (-57, -89, 2), (-30.4, -95, 2), (-13.6, -44, 5), (-1, -5, 4)], *spread(14, 17.5), GRIP, 1.8, 3, 6)
        cut(face, *[lathe('bare', [(way * 10, r), (way * 22, r)], PLAIN, z=z, axis='Y', at=x, sides=32) for x, z, r in ((-10, -16, 4.6), (-46, -86, 4.6), (-32, -48, 8))])
        made.append(face)
        made.append(lathe('disc', [(way * 14, 7.4), (way * 17, 7.4), (way * 17.5, 6.8), (way * 17.2, 6), (way * 17.2, 0.4)], PLAIN, z=-48, axis='Y', at=-32, sides=36))
        made += [slotted(x, z, way, 15.8, 3.3, BRIGHT, INSIDE, 1.5, turn) for x, z, turn in ((-10, -16, 0.7), (-46, -86, -0.4))]
    return made


def controls():
    made = [lathe('pin', [(-12.6, 1.4), (-12.2, 2.2), (12.2, 2.2), (12.6, 1.4)], BRIGHT, z=z, axis='Y', at=x, sides=16) for x, z in ((-32, 18), (16, 16), (48, 20))]
    stop = slab('stop', [(-2, 27, 1), (0, 21.6, 2), (24, 21, 2), (41, 23.6, 2), (41, 27, 1), (16, 28, 1)], 11.4, 14.8, DARK, 1, 2)
    cut(stop, *[block('line', (x, x + 0.8), (14, 18), (20, 30), INSIDE, 0) for x in (0.6, 2.6, 4.6, 6.6)])
    mode = lathe('mode', [(11.4, 5.4), (14.6, 5.4), (15.2, 4.8)], DARK, z=19, axis='Y', at=-8, sides=28)
    arm = slab('arm', [(-25, 24, 2), (-24, 20, 2), (-8, 14.6, 2), (-4, 19, 2), (-9, 23.4, 2)], 13, 15.4, DARK, 0.9, 2)
    dots = [rivet('dot', -15 + i * 4.6, 27.6, 1, 11.8, 0.9, RED if i else WHITE, 0.35) for i in range(4)]
    button = lathe('button', [(11, 4), (13.6, 4), (14.2, 3.2)], DARK, z=5, axis='Y', at=10, sides=24)
    return [*made, stop, mode, arm, *dots, button]


def barrel():
    pipe = lathe('barrel', [(22, 8), (60, 8), (61, 8.2), (142, 8.2), (143, 9.5), (190, 9.5), (191.6, 9), (MUZZLE, 7.4)], SHELL, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(136, 4.7), (MUZZLE - 2.4, 4.7), (MUZZLE + 1, 7)], INSIDE, z=BORE, sides=36))
    for x in (152, 164, 176):
        for way in (-1, 1):
            cut(pipe, slab('vent', [(x - 4.2, 48.6, 2), (x + 4.2, 48.6, 2), (x + 4.2, 57, 2), (x - 4.2, 57, 2)], *sorted((way * 2.4, way * 14)), INSIDE, 0, 1, 5))
    ring = lathe('ring', [(145, 9.2), (145.4, 10), (147.6, 10), (148, 9.2)], SHELL, z=BORE, sides=44)
    ramp = slab('ramp', [(22, 38), (44, 38), (44, 46), (22, 46)], -7.4, 7.4, BRIGHT, 1, 2)
    rod = lathe('rod', [(56, 3.4), (134, 3.4)], BRIGHT, z=32, sides=18)
    return [pipe, ring, ramp, rod]


def slide():
    body = run('slide', both([(12.4, 30.4), (12.4, 52, 3.4), (8.4, 59, 3)]), -50, 141, SHELL, 0.8, 3)
    cut(body, lathe('tunnel', [(20, 9.2), (130, 9.2)], INSIDE, z=BORE, sides=40), lathe('mouth', [(120, 8.9), (150, 8.9)], INSIDE, z=BORE, sides=44))
    cut(body, slab('open', [(20, 50.4, 3), (122, 50.4, 6), (126, 57, 2), (126, 70), (20, 70)], -20, 20, INSIDE, 0, 1, 5))
    cut(body, lathe('spring', [(46, 6.2), (150, 6.2)], INSIDE, z=32, sides=32), block('under', (-60, 48), (-8, 8), (24, 38), INSIDE, 0), slab('cocked', [(-60, 24), (-45, 24), (-45, 52), (-60, 52)], -4.2, 4.2, INSIDE, 0))
    combed(body, [-47.4 + i * 2.8 for i in range(10)], 1.4, 33, 53, 12.4, 0.9, SHELL, 0.08)
    for way in (-1, 1):
        cut(body, slab('scoop', [(36, 43, 4), (118, 43, 4), (118, 60), (36, 60)], *sorted((way * 11.5, way * 20)), SHELL, 0, 1, 6))
        cut(body, slab('nose', [(128, 28), (146, 28), (146, 36, 3), (132, 36, 4)], *sorted((way * 11.4, way * 20)), SHELL, 0, 1, 6))
    plug = lathe('plug', [(120, 5.8), (141.4, 5.8), (142, 5), (141.6, 3), (140, 2)], BRIGHT, z=32, sides=32)
    claw = slab('claw', [(-20, 49, 1), (20, 49, 1), (20, 53, 1), (-20, 53, 1)], -12.7, -9, DARK, 0.6)
    front = slab('sight', [(130, 57), (139, 57), (137.6, 63.6, 0.8), (131.4, 63.6, 0.8)], -1.8, 1.8, DARK, 0.4, 2)
    dot = lathe('dot', [(130.4, 1), (131.2, 1)], WHITE, z=61.6, sides=18)
    rear = slab('sight', [(-44.6, 57, 1), (-33, 57, 1), (-35, 62, 1.4), (-41, 64.6, 1), (-44.6, 64.6, 0.8)], -9, 9, DARK, 0.7, 2)
    cut(rear, block('notch', (-50, -30), (-2.2, 2.2), (61, 70), INSIDE, 0))
    spots = [lathe('dot', [(-45, 0.9), (-44.4, 0.9)], WHITE, y=way * 5.2, z=62, sides=18) for way in (-1, 1)]
    wings = []
    for way in (-1, 1):
        spread = lambda a, b: sorted((way * a, way * b))
        wings.append(lathe('hub', [(way * 11.4, 5.4), (way * 14.6, 5.4), (way * 15.2, 4.8)], DARK, z=49, axis='Y', at=-34, sides=30))
        wing = slab('wing', [(-37, 46, 2), (-37, 52, 2), (-26, 53.6, 2), (-21, 51, 2), (-22, 47.4, 2)], *spread(12.8, 17.2), DARK, 1.2, 2)
        wings.append(cut(wing, *[block('line', (x, x + 0.7), tuple(spread(16.7, 20)), (44, 56), INSIDE, 0) for x in (-29, -27, -25, -23)]))
        wings.append(rivet('dot', -40.5, 47, way, 12.2, 1, RED, 0.35))
    return [body, plug, claw, front, dot, rear, *spots, *wings]


def magazine():
    box = slab('box', [(-25, 24), (-30, 2), (-62, -122), (-30, -128), (-6, 0), (-1, 21), (-9, 24)], -8.5, 8.5, SHELL, 2, 3)
    cut(box, slab('mouth', [(-23, 12), (-4, 9), (0, 30), (-24, 30)], -5.6, 5.6, INSIDE, 0))
    for i in range(6):
        cut(box, lathe('hole', [(-12, 1.5), (-7.6, 1.5)], WHITE, z=-20 - i * 15, axis='Y', at=-34.4 - i * 3.9, sides=18))
    foot = slab('foot', [(-69, -119.6, 2), (-69.7, -127, 2), (-25, -134.7, 2), (-23, -128, 2)], -11.5, 11.5, DARK, 1.8, 3)
    return [box, foot]


def trigger():
    blade = slab('trigger', [(32, 15.9, 1), (40, 15.9, 1), (41.6, 7, 6), (40.2, -2, 6), (44, -12.4, 1.4), (41, -14, 1), (35.6, -4, 8), (34.6, 6, 6)], -4, 4, BRIGHT, 1.2, 3)
    return [blade]


def hammer():
    body = slab('hammer', [(-46, 24.4, 2), (-38.4, 26, 2), (-41.4, 41, 3), (-45, 49, 4), (-54, 52.1, 4), (-57.9, 47, 4), (-51, 38, 3)], -3.5, 3.5, DARK, 0.9, 2, 5)
    cut(body, lathe('hole', [(-8, 2.4), (8, 2.4)], INSIDE, z=46.4, axis='Y', at=-51, sides=22))
    return [cut(body, *[slab('line', [(-60, 50 - i * 2.2), (-55.6 - i * 0.5, 51 - i * 2.2), (-55.6 - i * 0.5, 50.3 - i * 2.2), (-60, 49.3 - i * 2.2)], -5, 5, INSIDE, 0) for i in range(3)])]


made = {
    'body': [*frame(), *foregrip(), *panels(), *controls(), *barrel()], 'action': slide(), 'trigger': trigger(), 'hammer': hammer(), 'mag': magazine(),
    'rounds': stack((-20, 1), (-13.6, 22), LEAN, 3, 5, BRASS, COPPER, split=2.2, scale=0.94, long=0.9),
}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (40 * MM, -13 * MM, 54 * MM), 'sights': (-40 * MM, 0, 65.4 * MM), 'pull': (-22 * MM, 0, 82 * MM), 'rightGrip': (-42.6 * MM, -31.9 * MM, -28 * MM), 'finger': (47.5 * MM, -1 * MM, 2.4 * MM), 'magazine': (-18 * MM, 0 * MM, 0 * MM)}
notes = {'style': 'slide', 'long': False, 'low': True, 'stroke': 38 * MM, 'pull': 'over'}
facts = {'butt': 69.75}
work('beretta', made, paints, marks, notes, {'trigger': (34 * MM, 0, 17 * MM), 'hammer': (-42 * MM, 0, 28 * MM)}, {'mag': 0.7, 'rounds': 0.6, 'body': 1, 'action': 1.15}, {'trigger': ('body',), 'hammer': ('body',), 'body': ('trigger', 'action'), 'action': (), 'mag': ('rounds',), 'rounds': ('mag',)}, facts)
