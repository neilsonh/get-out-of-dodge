import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import light
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 44
MUZZLE = 428
SIGHT = 134
WELL = -118

pack.clear()
left = etched('left', [('FAMAS F1', -20, 32, 6), ('CAL. 5.56 MM', -20, 23, 4), ('F 163904', -20, 15, 4)], (-66, 12), (40, 42), 1)
hull_ = polymer('hull', (0.052, 0.056, 0.06), rough=0.48, grain=1.1, wear=1.2, dust=0.5)
frame = enamel('frame', (0.115, 0.12, 0.122), rough=0.44, wear=1.7, dust=0.4, marks=(left,))
dark = steel('dark', (0.068, 0.068, 0.07), rough=0.36, wear=1.3)
tube = steel('tube', (0.088, 0.09, 0.095), rough=0.38, wear=0.9, soft=0.4)
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.27, wear=0.6, warm=(0.25, 0.23, 0.2))
tin = steel('tin', (0.165, 0.168, 0.17), rough=0.42, wear=1.3, warm=(0.16, 0.155, 0.145))
rubber = polymer('rubber', (0.022, 0.022, 0.022), rough=0.74, grain=0.7, wear=0.5)
inside = plain('inside', (0.015, 0.015, 0.015), 0.7, 0.4)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [hull_, frame, dark, tube, bright, tin, rubber, inside, brass, copper]
HULL, FRAME, DARK, TUBE, BRIGHT, TIN, RUBBER, INSIDE, BRASS, COPPER = (paint.material for paint in paints)


def stock():
    line = [(-326, 66, 9), (-326, -56, 10), (-308, -62, 10), (-214, -34, 22), (-164, -26, 8), (-76, -26, 5), (-70, 10, 5), (-60, 62, 6), (-96, 72, 12), (-300, 74, 10)]
    body = slab('stock', line, -22, 22, HULL, 6.4, 5, 8)
    cut(body, slab('port', [(-176, 18, 5), (-108, 18, 5), (-108, 44, 5), (-176, 44, 5)], -34, -9, INSIDE, 0, 1, 6), block('mouth', (WELL - 34, WELL + 34), (-12, 12), (-50, 14), INSIDE, 0))
    for way in (-1, 1):
        cut(body, slab('dish', [(-306, 44, 9), (-306, -34, 10), (-216, -14, 18), (-192, 44, 9)], *sorted((way * 20.4, way * 30)), HULL, 0, 1, 7))
        cut(body, block('seam', (-330, -50), sorted((way * 21.3, way * 30)), (53, 53.9), INSIDE, 0))
    cheek = slab('cheek', [(-280, 68, 4), (-130, 68, 4), (-142, 82, 8), (-268, 82, 8)], -17, 17, RUBBER, 5, 4, 6)
    ribs = [slab('rib', [(x, -22 + (x + 290) * 0.12, 2), (x + 5, -22 + (x + 290) * 0.12, 2), (x + 5, 38, 2), (x, 38, 2)], *sorted((way * 19.6, way * 21.8)), HULL, 1, 2) for x in range(-294, -214, 14) for way in (-1, 1)]
    pad = slab('pad', [(-322, 68, 9), (-322, -58, 9), (-338, -54, 9), (-340, 60, 9)], -21, 21, RUBBER, 4.4, 4, 7)
    cut(pad, *[block('line', (-344, -336.6), (-30, 30), (z, z + 1.8), INSIDE, 0) for z in range(-46, 58, 8)])
    cover = slab('cover', [(-174, 20, 5), (-110, 20, 5), (-110, 42, 5), (-174, 42, 5)], 20.6, 23.6, RUBBER, 1.4, 3)
    well = slab('well', [(WELL - 40, -16, 4), (WELL - 38, -36, 4), (WELL + 38, -33, 4), (WELL + 40, -16, 4)], -16.4, 16.4, FRAME, 2.4, 3)
    cut(well, block('mouth', (WELL - 32, WELL + 32), (-12, 12), (-60, 14), INSIDE, 0))
    catch = slab('catch', [(WELL + 38, -10, 3), (WELL + 50, -10, 3), (WELL + 50, -42, 4), (WELL + 40, -40, 4)], -8, 8, DARK, 1.8, 3)
    pins = [rivet('pin', x, z, way, 21.4, 3.6, DARK, 1.2) for way in (-1, 1) for x, z in ((-196, 60), (-84, 60))]
    return [body, cheek, *ribs, pad, cover, well, catch, *pins]


def middle():
    body = slab('middle', [(-74, 60, 3), (-74, 4, 5), (-34, -2, 5), (64, 2, 5), (92, 12, 8), (96, 66, 4), (-60, 70, 4)], -17, 17, FRAME, 3, 4)
    cut(body, block('slot', (18, 48), (-4.6, 4.6), (-10, 18), INSIDE, 0))
    for way in (-1, 1):
        cut(body, slab('panel', [(-62, 56, 4), (-62, 12, 4), (58, 12, 4), (74, 22, 4), (74, 56, 4)], *sorted((way * 16, way * 24)), FRAME, 0))
    rows = [(8, -10, 13, 23, 3.2), (-4, -11, 14.6, 23, 3), (-22, -15, 14.6, 21, 2.6), (-50, -22, 15, 20.6, 2.5), (-78, -29, 15.4, 21.4, 2.6), (-96, -33.4, 15.6, 22.4, 2.8), (-102, -35, 13.4, 20, 2.8)]
    grip = loft('grip', rows, HULL, 40, 4, across='Z')
    cut(grip, *[slab('line', [(-52 - i * 2, -26 - i * 7), (6 - i * 2, -26 - i * 7), (6 - i * 2, -24.4 - i * 7), (-52 - i * 2, -24.4 - i * 7)], *sorted((way * 13.6, way * 24)), HULL, 0) for i in range(9) for way in (-1, 1)])
    bow = strap('bow', [(-2, 2), (6, -22, 9), (24, -31, 9), (64, -29, 9), (76, -14, 8), (80, 6)], 13, 3.2, FRAME, bevel=1, curve=8)
    dial = lathe('dial', [(-7, 7), (-6, 8.4), (6, 8.4), (7, 7)], DARK, axis='Z', at=61, sides=24)
    dial.location.z = -1 * MM
    pins = [rivet('pin', x, z, way, 16.4, 3.6, DARK, 1.2) for way in (-1, 1) for x, z in ((-52, 30), (64, 40))]
    return [body, grip, bow, dial, *pins]


def handle():
    line = [(-134, 66), (-124, 108, 10), (-108, 124, 10), (-60, 126, 8), (150, 126, 14), (196, 98, 18), (222, 66)]
    body = slab('carry', line, -13, 13, HULL, 3.4, 4, 8)
    cut(body, slab('window', [(-96, 72, 6), (-82, 104, 10), (136, 104, 14), (178, 72, 7)], -30, 30, HULL, 0, 1, 8))
    cut(body, slab('trough', [(-90, 118), (142, 118), (142, 140), (-90, 140)], -7.4, 7.4, INSIDE, 0))
    ribs = [slab('rib', [(x, 109), (x + 4, 109), (x + 4, 120), (x, 120)], *sorted((way * 12, way * 14)), HULL, 0.7) for x in range(-60, 126, 14) for way in (-1, 1)]
    rail = slab('rail', [(-66, 66, 2), (190, 66, 2), (188, 77, 3), (-62, 77, 3)], -10, 10, FRAME, 2, 3)
    cut(rail, slab('track', [(-10, 72), (104, 72), (104, 90), (-10, 90)], -4, 4, INSIDE, 0))
    leaf = slab('leaf', [(-72, 117, 1), (-67, 117, 1), (-67, 141, 5), (-72, 141, 5)], -7, 7, DARK, 0.8, 2, 6)
    cut(leaf, lathe('eye', [(-90, 3.6), (-50, 3.6)], INSIDE, z=SIGHT, sides=32), lathe('dish', [(-74, 5.2), (-70.6, 3.8)], INSIDE, z=SIGHT, sides=32))
    wings = [slab('wing', [(-86, 122), (-54, 122), (-60, 140, 6), (-68, 146, 5), (-80, 140, 6)], *sorted((way * 8.6, way * 12)), HULL, 1.2, 3, 6) for way in (-1, 1)]
    post = lathe('post', [(116, 3), (124, 2.6), (125, 1.3), (SIGHT, 1.1)], DARK, axis='Z', at=130, sides=16)
    ears = [slab('ear', [(116, 122), (146, 122), (138, 142, 5), (124, 142, 5)], *sorted((way * 7.8, way * 11)), HULL, 1, 3, 6) for way in (-1, 1)]
    return [body, *ribs, rail, leaf, *wings, post, *ears]


def front():
    line = [(82, 20, 4), (90, 6, 8), (118, -2, 14), (196, 0, 14), (244, 14, 12), (256, 28, 8), (256, 58, 6), (228, 68, 8), (84, 68, 3)]
    body = slab('guard', line, -23, 23, HULL, 8, 5, 8)
    for way in (-1, 1):
        cut(body, *[slab('vent', [(x, 47, 2.4), (x + 18, 47, 2.4), (x + 18, 53, 2.4), (x, 53, 2.4)], *sorted((way * 19, way * 34)), INSIDE, 0) for x in range(104, 224, 28)])
        cut(body, *[slab('flute', [(x, 8, 2), (x + 4, 8, 2), (x + 4, 38, 2), (x, 38, 2)], *sorted((way * 21.6, way * 34)), HULL, 0) for x in range(108, 230, 12)])
    cap = lathe('cap', [(252, 15), (254, 17), (264, 17), (266, 13)], DARK, z=BORE, sides=48)
    ringed = [(262, 9.6), (300, 9.2)]
    for x in (302, 316, 330):
        ringed += [(x, 9.2), (x + 0.6, 11.2), (x + 5, 11.2), (x + 5.6, 9.2)]
    pipe = lathe('barrel', [*ringed, (372, 8.6), (373, 10.8), (MUZZLE - 2, 10.8), (MUZZLE, 9.4)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(386, 5.6), (MUZZLE - 3, 6.6), (MUZZLE + 1, 7.8)], INSIDE, z=BORE, sides=30))
    slots = []
    for i in range(6):
        turn = math.tau * i / 6
        slots.append(lathe('slot', [(384, 0.8), (387, 2), (416, 2), (419, 0.8)], INSIDE, y=math.cos(turn) * 10, z=BORE + math.sin(turn) * 10, sides=12))
    cut(pipe, *slots)
    collar = slab('collar', [(262, 30, 4), (286, 30, 4), (286, 60, 5), (278, 68, 4), (268, 68, 4), (262, 60, 5)], -14, 14, FRAME, 2.4, 3)
    legs = []
    for way in (-1, 1):
        y = way * 27.6
        pivot = lathe('pivot', [(way * 12, 6), (way * 32, 6), (way * 33, 4.6)], DARK, z=50, axis='Y', at=274, sides=24)
        leg = strap('leg', [(276, 50), (236, 57, 30), (10, 67)], 7.6, 7.6, TUBE, y=y, bevel=1.8, curve=5)
        foot = slab('foot', [(-10, 62, 3), (18, 60, 3), (18, 74, 3), (-6, 78, 4), (-14, 72, 3)], *sorted((way * 22.6, way * 32)), RUBBER, 2, 3)
        clip = slab('clip', [(90, 55, 2), (104, 55, 2), (104, 71, 2), (90, 71, 2)], *sorted((way * 21, way * 33)), DARK, 1.4, 2)
        legs += [pivot, leg, foot, clip]
    return [body, cap, pipe, collar, *legs]


def cocker():
    slide = slab('slide', [(56, 73, 1), (92, 73, 1), (92, 80, 2), (56, 80, 2)], -5.6, 5.6, BRIGHT, 1, 2)
    knob = slab('knob', [(66, 78, 2), (82, 78, 2), (84, 95, 4), (76, 98, 4), (64, 92, 4)], -9, 9, DARK, 2.4, 3)
    cut(knob, *[block('line', (58, 90), sorted((way * 8, way * 14)), (z, z + 1.3), INSIDE, 0) for z in (82, 85.4, 88.8) for way in (-1, 1)])
    return [slide, knob]


def bolt():
    body = slab('bolt', [(-182, 16, 2), (-104, 16, 2), (-104, 45, 4), (-182, 45, 4)], -15, 8, BRIGHT, 2.6, 3)
    claw = slab('claw', [(-134, 28, 1), (-105, 28, 1), (-105, 34, 1), (-134, 34, 1)], -16.6, -13, DARK, 0.7, 2)
    return [body, claw]


def trigger():
    return [slab('blade', [(22, 12, 3), (40, 12, 3), (43, 0, 6), (38.6, -9, 8), (43, -19, 2), (39, -20.6, 1), (32, -9, 8), (32, 0, 6), (23, 6, 4)], -4.4, 4.4, DARK, 1.6, 2)]


def magazine():
    body = slab('magbody', [(WELL - 29, 10), (WELL - 29, -60), (WELL - 24, -142), (WELL + 34, -138), (WELL + 29, -60), (WELL + 29, 10)], -10.8, 10.8, TIN, 1.8, 3)
    cut(body, block('mouth', (WELL - 24, WELL + 24), (-7.4, 7.4), (0, 20), INSIDE, 0))
    ribs = [slab('rib', [(WELL + x, -34), (WELL + x + 4, -34), (WELL + x + 8.6, -130), (WELL + x + 4.6, -130)], *sorted((way * 10.2, way * 12)), TIN, 0.7, 2) for x in (-18, -3, 12) for way in (-1, 1)]
    floor = slab('floor', [(WELL - 26, -146, 2), (WELL + 37, -142, 2), (WELL + 37, -136, 1), (WELL - 26, -140, 1)], -12.6, 12.6, TIN, 1.4, 2)
    return [body, *ribs, floor]


made = {'body': [*stock(), *middle(), *handle(), *front()], 'action': cocker(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*light(WELL, 3, 11, BRASS, COPPER), *light(WELL, -3, 6, BRASS, COPPER)]}
marks = {
    'finger': (36 * MM, 0, -8 * MM), 'rightGrip': (-16 * MM, 0, -22 * MM), 'magazine': (WELL * MM, 0, -20 * MM), 'leftGrip': (172 * MM, 0, -1 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (-142 * MM, -27 * MM, 32 * MM), 'sights': (-70 * MM, 0, SIGHT * MM), 'pull': (74 * MM, 26 * MM, 90 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 58 * MM, 'pull': 'L'}
work('famas', made, paints, marks, notes, {'trigger': (30 * MM, 0, 16 * MM)}, {'rounds': 0.6, 'action': 0.8, 'bolt': 0.7}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'bolt': (), 'mag': (), 'rounds': ('mag',)})
