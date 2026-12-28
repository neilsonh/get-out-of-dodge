import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 46
MUZZLE = 532
TUBE = 15
SIGHT = 88

pack.clear()
left = etched('left', [('SPAS-12', 72, 45, 8), ('CAL. 12 GA.  2 3/4', 72, 35, 4.6), ('AE 41077', 72, 26, 4.4)], (10, 20), (134, 56), 1)
alloy = enamel('alloy', (0.075, 0.078, 0.083), rough=0.4, wear=1.9, dust=0.4, marks=(left,))
dark = steel('dark', (0.064, 0.064, 0.066), rough=0.36, wear=1.3)
pipe_ = steel('pipe', (0.085, 0.086, 0.09), rough=0.36, wear=1.0, soft=0.4)
shroud = steel('shroud', (0.098, 0.1, 0.104), rough=0.46, wear=1.6, warm=(0.12, 0.105, 0.09))
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.27, wear=0.7, warm=(0.25, 0.23, 0.2))
nylon = polymer('nylon', (0.036, 0.036, 0.038), rough=0.5, grain=1.2, wear=1.2, dust=0.4)
inside = plain('inside', (0.015, 0.015, 0.015), 0.7, 0.4)
paints = [alloy, dark, pipe_, shroud, bright, nylon, inside]
ALLOY, DARK, PIPE, SHROUD, BRIGHT, NYLON, INSIDE = (paint.material for paint in paints)


def receiver():
    body = slab('receiver', [(-62, 58, 6), (-62, 16, 6), (-44, 2, 6), (150, -4, 3), (158, 4, 3), (158, 66, 3), (-46, 70, 6)], -18, 18, ALLOY, 4, 4)
    cut(body, slab('port', [(54, 34, 5), (132, 34, 5), (132, 61, 5), (54, 61, 5)], -30, -9, INSIDE, 0, 1, 6), slab('mouth', [(50, -20), (142, -20), (142, 6), (50, 6)], -11.4, 11.4, INSIDE, 0))
    cut(body, slab('channel', [(84, 12), (170, 12), (170, 23), (84, 23)], 15, 24, INSIDE, 0))
    for way in (-1, 1):
        cut(body, slab('step', [(-50, 24, 4), (30, 24, 4), (30, 11, 4), (-38, 11, 4)], *sorted((way * 16.8, way * 26)), ALLOY, 0))
        cut(body, block('seam', (-70, 170), sorted((way * 17.3, way * 26)), (63.4, 64.3), INSIDE, 0))
    lifter = slab('lifter', [(52, 3, 1), (136, 5, 1), (136, 9), (52, 7)], -10.6, 10.6, BRIGHT, 0.8, 2)
    pins = [rivet('pin', x, z, way, 17.4, r, BRIGHT, 1.2) for way in (-1, 1) for x, z, r in ((-28, 17, 4), (22, 17, 3.4), (146, 40, 3.6))]
    lever = slab('lever', [(4, 19, 3), (22, 14, 3), (24, 18, 3), (8, 24, 3)], 16, 20.6, DARK, 1.2, 2)
    bow = strap('bow', [(0, 3), (6, -20, 9), (20, -29, 9), (62, -28, 9), (74, -14, 8), (78, 2)], 13, 3.2, ALLOY, bevel=1, curve=8)
    button = lathe('button', [(-23, 4.4), (-22, 5.4), (-15, 5.4)], BRIGHT, z=22, axis='Y', at=42, sides=24)
    return [body, lifter, *pins, lever, bow, button]


def grip():
    rows = [(12, -20, 13, 22, 3.2), (0, -19, 14.6, 22.4, 3), (-20, -20, 14.8, 20.6, 2.6), (-48, -25, 15, 20.4, 2.5), (-76, -32, 15.4, 21.4, 2.6), (-96, -37, 15.8, 22.6, 2.8), (-102, -38.4, 13.4, 20, 2.8)]
    body = loft('grip', rows, NYLON, 40, 4, across='Z')
    cut(body, *[slab('line', [(-54 - i * 2, -24 - i * 7), (4 - i * 2, -24 - i * 7), (4 - i * 2, -22.4 - i * 7), (-54 - i * 2, -22.4 - i * 7)], *sorted((way * 13.4, way * 24)), NYLON, 0) for i in range(9) for way in (-1, 1)])
    return [body]


def stock():
    hinge = slab('hinge', [(-84, 24, 4), (-56, 20, 4), (-56, 62, 4), (-74, 64, 5), (-84, 56, 4)], -15, 15, DARK, 2.2, 3)
    axle = lathe('axle', [(-22, 5), (-21, 6.4), (21, 6.4), (22, 5)], BRIGHT, z=50, axis='Y', at=-68, sides=28)
    arms = []
    for way in (-1, 1):
        arm = slab('arm', [(-72, 58, 6), (-72, 38, 6), (-200, 22, 30), (-312, 18, 6), (-312, 32, 6), (-200, 40, 30)], *sorted((way * 13.4, way * 18)), SHROUD, 1.2, 3, 8)
        cut(arm, slab('slot', [(-104, 49, 4), (-104, 42, 4), (-196, 29, 5), (-296, 24, 3), (-296, 27.4, 3), (-196, 35, 5)], -40, 40, SHROUD, 0, 1, 6))
        arms.append(arm)
    ties = [lathe('tie', [(-17, 4), (17, 4)], DARK, z=z, axis='Y', at=x, sides=18) for x, z in ((-200, 31),)]
    plate = slab('plate', [(-306, 44, 5), (-306, -76, 6), (-314, -80, 6), (-318, 44, 5)], -18.4, 18.4, SHROUD, 2.4, 4, 7)
    cut(plate, *[block('line', (-322, -316), (-14, 14), (z, z + 1.8), INSIDE, 0) for z in range(-66, 38, 8)])
    web = slab('web', [(-308, 24), (-284, 24, 6), (-300, -20, 20), (-308, -60)], -3, 3, SHROUD, 0.8, 2)
    hook = strap('hook', [(-312, -66), (-280, -72, 12), (-262, -58, 12), (-268, -40)], 15, 4, SHROUD, bevel=1.2, curve=8)
    return [hinge, axle, *arms, *ties, plate, web, hook]


def barrel():
    pipe = lathe('barrel', [(152, 14.6), (160, 13.6), (MUZZLE - 40, 12.4), (MUZZLE - 39, 14.2), (MUZZLE - 2, 14.2), (MUZZLE, 12.8)], PIPE, z=BORE, sides=48)
    cut(pipe, lathe('bore', [(420, 9.3), (MUZZLE - 3, 9.6), (MUZZLE + 1, 10.8)], INSIDE, z=BORE, sides=40))
    under = lathe('tube', [(150, 12.6), (476, 12.6)], PIPE, z=TUBE, sides=44)
    knurls = [(476, 12), (477, 14.4), (479, 14.4)]
    for i in range(5):
        knurls += [(480 + i * 5, 14.4), (481 + i * 5, 13.2), (483 + i * 5, 13.2), (484 + i * 5, 14.4)]
    cap = lathe('cap', [*knurls, (506, 14.4), (508, 12), (509, 6)], DARK, z=TUBE, sides=44)
    clamp = slab('clamp', [(462, 2, 5), (474, 2, 5), (474, 60, 6), (462, 60, 6)], -15.8, 15.8, DARK, 3.4, 3)
    arch = [(18.4, BORE - 6, 1), (18.4, BORE + 13, 6), (11, BORE + 21, 4), (-11, BORE + 21, 4), (-18.4, BORE + 13, 6), (-18.4, BORE - 6, 1), (-16.6, BORE - 6), (-16.6, BORE + 12.4, 5), (-10.4, BORE + 19, 4), (10.4, BORE + 19, 4), (16.6, BORE + 12.4, 5), (16.6, BORE - 6)]
    shield = run('shield', arch, 158, 448, SHROUD, 0.5)
    for i in range(9):
        x = 176 + i * 29
        cut(shield, block('vent', (x, x + 20), (-7, 7), (BORE + 14, BORE + 30), INSIDE, 0))
        cut(shield, *[slab('vent', [(x, BORE + 1, 2.4), (x + 20, BORE + 1, 2.4), (x + 20, BORE + 9, 2.4), (x, BORE + 9, 2.4)], *sorted((way * 12, way * 26)), INSIDE, 0) for way in (-1, 1)])
    bands = [slab('band', [(x, BORE - 9, 2), (x + 8, BORE - 9, 2), (x + 8, BORE + 22.6, 3), (x, BORE + 22.6, 3)], -19.6, 19.6, DARK, 3, 3) for x in (442,)]
    base = slab('base', [(494, 56), (526, 56), (522, 66, 3), (516, 90, 3), (508, 90, 3), (500, 66, 4)], -4.4, 4.4, DARK, 1.2, 2)
    ears = [slab('ear', [(504, 76), (522, 76), (518, 95, 4), (508, 95, 4)], *sorted((way * 7.6, way * 10)), DARK, 0.9, 2) for way in (-1, 1)]
    foot = slab('foot', [(500, 72, 1), (526, 72, 1), (524, 77, 1), (502, 77, 1)], -10, 10, DARK, 1, 2)
    return [pipe, under, cap, clamp, shield, *bands, base, *ears, foot]


def sights():
    base = slab('rear', [(-44, 68), (-10, 68), (-14, 76, 3), (-40, 76, 3)], -10, 10, DARK, 1.4, 2)
    leaf = slab('leaf', [(-32, 74), (-27, 74), (-27, 94, 5), (-32, 94, 5)], -8, 8, DARK, 0.8, 2, 6)
    cut(leaf, lathe('eye', [(-50, 3.8), (-10, 3.8)], INSIDE, z=SIGHT, sides=32), lathe('dish', [(-34, 5.4), (-31, 4)], INSIDE, z=SIGHT, sides=32))
    return [base, leaf]


def pump():
    made = []
    rows = [(196, TUBE, 19, 19, 2.6), (200, TUBE, 23, 22, 2.8), (212, TUBE, 24.6, 23.4, 3), (330, TUBE, 24.6, 23.4, 3), (344, TUBE, 23, 22, 2.8), (348, TUBE, 19, 19, 2.6)]
    body = loft('pump', rows, NYLON, 48, 5)
    cut(body, lathe('hollow', [(180, 13.2), (360, 13.2)], INSIDE, z=TUBE, sides=40), block('barrelway', (180, 360), (-20, 20), (BORE - 13.4, 80), INSIDE, 0))
    for k in range(9):
        x = 214 + k * 13
        cut(body, *[slab('flute', [(x, -30), (x + 6, -30), (x + 6, 26), (x, 26)], *sorted((way * 22.4, way * 34)), NYLON, 0) for way in (-1, 1)], slab('flute', [(x, -12), (x + 6, -12), (x + 6, -6.2), (x, -6.2)], -30, 30, NYLON, 0))
    made.append(body)
    made.append(slab('stop', [(340, -6, 4), (340, -18, 5), (352, -20, 5), (354, 0, 4)], -12, 12, NYLON, 2.6, 3))
    made += [slab('bar', [(78, 13, 1), (200, 13, 1), (200, 22, 1), (78, 22, 1)], 15.6, 18.8, BRIGHT, 0.7, 2)]
    bolt = lathe('bolt', [(56, 12), (130, 12), (131, 11)], BRIGHT, z=BORE + 1, sides=40)
    claw = slab('claw', [(92, 43, 1), (130, 43, 1), (130, 49, 1), (92, 49, 1)], -13, -8, DARK, 0.8, 2)
    knob = slab('knob', [(62, 40, 3), (76, 40, 3), (76, 48, 3), (62, 48, 3)], -31, -11, BRIGHT, 2, 3)
    return [*made, bolt, claw, knob]


def trigger():
    return [slab('blade', [(28, 8, 3), (42, 8, 3), (45, -3, 6), (41, -13, 8), (45, -22, 2), (42, -23.4, 1), (35, -13, 8), (36, -3, 6), (29, 2, 4)], -4, 4, BRIGHT, 1.5, 2)]


made = {'body': [*receiver(), *grip(), *stock(), *barrel(), *sights()], 'action': pump(), 'trigger': trigger()}
marks = {
    'finger': (38 * MM, 0, -11 * MM), 'rightGrip': (-20 * MM, 0, -22 * MM), 'leftGrip': (272 * MM, 0, -12 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (94 * MM, -21 * MM, 50 * MM), 'sights': (-30 * MM, 0, SIGHT * MM),
}
notes = {'style': 'pump', 'long': True, 'stroke': 80 * MM}
work('spas12', made, paints, marks, notes, {'trigger': (34 * MM, 0, 12 * MM)}, {'action': 0.95}, {'trigger': ('body',), 'body': ('trigger',), 'action': ()})
