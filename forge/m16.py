import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import light
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 46
MUZZLE = 658
SIGHT = 110

pack.clear()
left = etched('left', [('RIFLE  M16A2', 104, 22, 4.4), ('CAL. 5.56 MM', 104, 15.6, 3.6), ('9 036 518', 104, 9.4, 3.8), ('SAFE', 26, 31.6, 2.8), ('SEMI', 3, 34.4, 2.8), ('BURST', -21, 31.6, 2.8)], (-32, 0), (140, 40), 1)
shell = enamel('shell', (0.088, 0.092, 0.094), rough=0.46, wear=1.7, marks=(left,), dust=0.4)
dark = steel('dark', (0.066, 0.066, 0.067), rough=0.36, wear=1.4)
tube = steel('tube', (0.08, 0.082, 0.086), rough=0.4, wear=0.9, soft=0.4)
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.27, wear=0.6, warm=(0.25, 0.23, 0.2))
tin = steel('tin', (0.17, 0.175, 0.18), rough=0.44, wear=1.2, warm=(0.16, 0.155, 0.145))
nylon = polymer('nylon', (0.03, 0.03, 0.031), rough=0.5, grain=1.2, wear=1.2, dust=0.4)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, dark, tube, bright, tin, nylon, inside, brass, copper]
SHELL, DARK, TUBE, BRIGHT, TIN, NYLON, INSIDE, BRASS, COPPER = (paint.material for paint in paints)


def lower():
    body = slab('lower', [(-66, 40), (-66, 31, 5), (-52, 20, 6), (-30, 10, 5), (72, 10, 2), (72, 40)], -11.2, 11.2, SHELL, 1.4, 2)
    cut(body, block('slot', (22, 46), (-4.2, 4.2), (0, 20), INSIDE, 0))
    well = slab('well', [(68, 40), (69, -6, 2), (74, -13, 3), (128, -10, 3), (133, -2, 4), (135, 22, 5), (148, 31, 2), (148, 40)], -13, 13, SHELL, 2, 3)
    cut(well, block('mouth', (79, 127), (-10, 10), (-20, 24), INSIDE, 0))
    cut(well, *[slab('panel', [(76, 27, 3), (77, -4, 3), (127, -1.6, 3), (128, 27, 3)], *sorted((way * 12.3, way * 15)), SHELL, 0) for way in (-1, 1)])
    ribs = [block('rib', (133, 136.2), (y - 0.9, y + 0.9), (0, 21), SHELL, 0.5) for y in (-8, -4, 0, 4, 8)]
    pins = [rivet('pin', x, z, way, 11, 3, DARK, 0.9) for way in (-1, 1) for x, z in ((34, 18), (58, 25))]
    pins += [rivet('push', x, z, way, 12.2, 4.4, DARK, 1.6) for way in (-1, 1) for x, z in ((-52, 34), (142, 34))]
    hub = lathe('hub', [(11, 5.4), (14, 5.4), (14.8, 4.4)], DARK, z=27, axis='Y', at=4, sides=24)
    lever = slab('lever', [(2, 23, 3), (22, 26.6, 2), (22, 30.4, 2), (4, 31, 3), (0, 27, 3)], 13.4, 17.4, DARK, 1, 2)
    release = lathe('release', [(-17, 4), (-16.4, 5.2), (-10, 5.2)], DARK, z=21, axis='Y', at=70, sides=24)
    cut(release, *[block('line', (62, 78), (-18, -16.2), (z, z + 0.9), DARK, 0) for z in (18.4, 20.6, 22.8)])
    fence = strap('fence', [(60, 28), (60, 14, 5), (80, 14, 5), (80, 28)], 4, 2.4, SHELL, y=-13, bevel=0.6)
    catch = slab('catch', [(66, 18, 3), (76, 18, 3), (75, 33, 1), (79, 36, 2), (78, 43, 3), (67, 43, 3), (66, 34, 2)], 11, 16, DARK, 1.2, 2)
    cut(catch, *[block('line', (64, 82), (15.2, 18), (z, z + 1), DARK, 0) for z in (37, 39.2, 41.4)])
    bow = strap('bow', [(-2, 12), (8, -13, 9), (24, -18, 7), (62, -14, 7), (72, -4)], 11, 2.6, SHELL, bevel=0.8, curve=6)
    return [body, well, *ribs, *pins, hub, lever, release, fence, catch, bow]


def upper():
    body = run('upper', [(-12.4, 38), (-12.4, 56, 5), (-9, 67, 3), (9, 67, 3), (12.4, 56, 5), (12.4, 38)], -64, 151, SHELL, 1, 2)
    cut(body, lathe('tunnel', [(-70, 10.2), (138, 10.2)], INSIDE, z=BORE + 2, sides=32), slab('port', [(62, 41.6, 2), (116, 41.6, 2), (116, 56, 2), (62, 56, 2)], -20, -6, INSIDE, 0))
    cut(body, block('handleway', (-70, -30), (-7, 7), (58, 64), INSIDE, 0))
    lip = slab('lip', [(56, 41, 2), (120, 41, 2), (120, 38.6, 1), (56, 38.6, 1)], -14.6, -12, SHELL, 0.5)
    door = slab('door', [(62, 27.4, 1.6), (116, 27.4, 1.6), (116, 40, 1), (62, 40, 1)], -15.6, -14, DARK, 0.5)
    hinge = lathe('hinge', [(54, 1.7), (122, 1.7)], BRIGHT, y=-14.4, z=39.8, sides=12)
    shield = slab('shield', [(42, 38, 2), (58, 46, 2), (60, 58, 2), (46, 64, 4)], -19.6, -11, SHELL, 2, 3)
    assist = lathe('assist', [(-10, 5), (-9, 6.6), (-3, 6.6), (-2.6, 4.4), (6, 4.4)], DARK, y=-13, z=52, sides=28)
    cut(assist, *[block('line', (-12, -8.6), (-22, -4), (z, z + 1), INSIDE, 0) for z in (48.5, 51.5, 54.5)])
    housing = lathe('housing', [(3, 6), (5, 8), (34, 8), (40, 5)], SHELL, y=-13, z=52, sides=28)
    seam = [block('seam', (-60, 150), sorted((way * 12, way * 12.9)), (43, 43.8), SHELL, 0.2) for way in (-1, 1)]
    return [body, lip, door, hinge, shield, assist, housing, *seam]


def carry():
    frame = slab('carry', [(-61, 62), (-61, 92, 5), (-54, 101, 4), (-18, 101, 4), (-6, 96, 6), (100, 96, 12), (142, 62)], -8.2, 8.2, SHELL, 2, 2, 6)
    cut(frame, slab('window', [(-28, 69.6, 5), (-22, 86, 6), (94, 86, 8), (116, 69.6, 5)], -20, 20, SHELL, 0, 1, 8))
    cut(frame, slab('groove', [(0, 93.4, 1), (92, 93.4, 1), (92, 100), (0, 100)], -3.4, 3.4, SHELL, 0))
    cut(frame, slab('bay', [(-51, 86.4, 1), (-25, 86.4, 1), (-25, 93.4, 1), (-51, 93.4, 1)], -20, 20, INSIDE, 0))
    wheel = lathe('wheel', [(86.8, 10.4), (87.4, 11.4), (92.4, 11.4), (93, 10.4)], DARK, axis='Z', at=-38, sides=48)
    cut(wheel, *[lathe('knurl', [(84, 0.8), (96, 0.8)], INSIDE, axis='Z', at=-38 + math.cos(math.tau * i / 18) * 11.7, y=math.sin(math.tau * i / 18) * 11.7, sides=6) for i in range(18)])
    wings = [slab('wing', [(-58, 99), (-18, 99), (-23, 108, 4), (-29, 118, 5), (-44, 118, 5), (-53, 108, 4)], *sorted((way * 8.4, way * 11.4)), SHELL, 1, 2, 5) for way in (-1, 1)]
    bed = slab('bed', [(-52, 98), (-24, 98), (-25, 103, 1), (-51, 103, 1)], -8.6, 8.6, DARK, 0.8, 2)
    leaf = slab('leaf', [(-41, 102), (-36.6, 102), (-36.6, 115.6, 4), (-41, 115.6, 4)], -6, 6, DARK, 0.7, 2)
    cut(leaf, lathe('eye', [(-60, 3.9), (-20, 3.9)], INSIDE, z=SIGHT, sides=30), lathe('dish', [(-43, 5.2), (-40, 4)], INSIDE, z=SIGHT, sides=30))
    knob = lathe('knob', [(-19.6, 5.4), (-19, 6.6), (-14.4, 6.6), (-14, 5), (-11, 5)], DARK, z=107, axis='Y', at=-38, sides=30)
    cut(knob, *[lathe('knurl', [(-22, 0.8), (-13, 0.8)], INSIDE, axis='Y', at=-38 + math.cos(math.tau * i / 12) * 6.9, z=107 + math.sin(math.tau * i / 12) * 6.9, sides=6) for i in range(12)])
    pivot = [lathe('pivot', [(11, 3.4), (12.6, 3.4), (13, 2.6)], DARK, z=107, axis='Y', at=-38, sides=20)]
    return [frame, wheel, *wings, bed, leaf, knob, *pivot]


def stock():
    plate = slab('endplate', [(-69, 27, 4), (-63, 27, 2), (-63, 66, 2), (-69, 66, 4)], -14.6, 14.6, SHELL, 1, 2)
    rows = [(-68, 47, 15.4, 18.4, 3), (-78, 46.6, 17, 19.4, 3), (-116, 43, 17.6, 22.6, 3), (-160, 35.4, 18, 29.8, 3.2), (-220, 23, 18.6, 42, 3.4), (-280, 10.6, 19.2, 54.4, 3.6), (-326, 1.6, 19.6, 63.4, 3.8), (-331, 1.4, 19, 63, 3.8)]
    body = loft('stock', rows, NYLON, 48, 3)
    ribs = [slab('rib', [(-318, z), (-292 + (z + 40) * 0.1, z), (-292 + (z + 40) * 0.1, z + 2.6), (-318, z + 2.6)], *sorted((way * 18.4, way * 20.2)), NYLON, 0.7) for z in range(-42, 50, 10) for way in (-1, 1)]
    pad = loft('pad', [(-330, 1, 18.6, 62.4, 3.8), (-332, 1, 19.8, 63.6, 3.8), (-338, 1, 19.6, 63.2, 3.8), (-340, 1, 18, 61.6, 3.8)], NYLON, 48, 2)
    cut(pad, *[block('line', (-344, -339), (-15, 15), (z, z + 1.8), INSIDE, 0) for z in [*range(-54, -28, 6), *range(34, 58, 6)]])
    trap = slab('trap', [(-341.2, -24, 1), (-338, -24, 1), (-338, 28, 1), (-341.2, 28, 1)], -11, 11, DARK, 0.8, 2)
    cut(trap, block('nick', (-344, -340.2), (-4, 4), (20, 23), INSIDE, 0))
    screws = [lathe('screw', [(-341.4, 3), (-341, 4), (-338, 4)], DARK, z=z, sides=24) for z in (32, -30)]
    swivel = strap('swivel', [(-300, -52), (-298, -66, 6), (-274, -62, 6), (-276, -48)], 26, 3, DARK, bevel=1, curve=6)
    cut(swivel, block('gap', (-296, -279), (-9, 9), (-80, -40), INSIDE, 0))
    return [plate, body, *ribs, pad, trap, *screws, swivel]


def grip():
    rows = [(13, -7, 11.6, 21, 3.4), (3, -9, 12.8, 19.4, 2.8), (-9, -13, 13.6, 18.8, 2.6), (-22, -18, 14, 19, 2.6), (-32, -21, 14.6, 20.4, 2.6), (-40, -25, 14.2, 19.6, 2.6), (-60, -33, 14.6, 20.4, 2.6), (-78, -40.4, 15, 22, 2.8), (-87, -44, 14.6, 22, 3), (-90, -45.2, 12.6, 20, 3)]
    body = loft('grip', rows, NYLON, 36, 4, across='Z')
    cut(body, *[slab('line', [(-72 - i * 2.2, -16 - i * 7), (-46 - i * 2.2, -16 - i * 7), (-46 - i * 2.2, -14.4 - i * 7), (-72 - i * 2.2, -14.4 - i * 7)], -6, 6, NYLON, 0) for i in range(9)])
    pads = [slab('pad', [(-22 - i * 1.55, -20 - i * 4), (-8 - i * 1.55, -20 - i * 4), (-8 - i * 1.55, -18 - i * 4), (-22 - i * 1.55, -18 - i * 4)], *sorted((way * 13, way * 15.2)), NYLON, 0, 1) for i in range(13) for way in (-1, 1)]
    return [body, *pads]


def front():
    ring = lathe('delta', [(149, 19), (150, 21), (157, 26.4), (164, 27.4), (166, 25.4)], DARK, z=BORE, sides=56)
    line = [(163, 21)]
    x, count = 165, 26
    for k in range(count):
        size = 25 - 3 * k / count
        line += [(x, size), (x + 6.4, size), (x + 7.6, size - 1.9), (x + 10.2, size - 1.9)]
        x += 11.5
    guard = lathe('guard', [*line, (x, 22), (x + 4, 21.6), (x + 5, 18)], NYLON, z=BORE, sides=28)
    vents = []
    for turn in (math.pi / 2 - 0.34, math.pi / 2 + 0.34):
        for k in range(1, count - 1, 2):
            at = 165 + k * 11.5 + 8.9
            vents.append(lathe('vent', [(at - 2.6, 1.2), (at - 1.3, 2.6), (at + 1.3, 2.6), (at + 2.6, 1.2)], INSIDE, y=math.cos(turn) * 23, z=BORE + math.sin(turn) * 23, sides=6))
    cut(guard, *vents)
    seam = [block('seam', (166, x + 2), sorted((way * 18, way * 30)), (BORE - 0.45, BORE + 0.45), INSIDE, 0) for way in (-1, 1)]
    cut(guard, *seam)
    cap = lathe('cap', [(x + 3, 21), (x + 4, 23), (x + 8, 23), (x + 9.4, 21), (x + 9.4, 9)], DARK, z=BORE, sides=56)
    pipe = lathe('barrel', [(150, 10), (x + 40, 9.2), (x + 42, 10), (614, 9.4)], TUBE, z=BORE, sides=44)
    washer = lathe('washer', [(611, 10.4), (615, 10.4)], BRIGHT, z=BORE, sides=30)
    cage = lathe('cage', [(614, 10), (615, 11), (654, 11), (MUZZLE, 9.6)], DARK, z=BORE, sides=48)
    cut(cage, lathe('bore', [(624, 7), (654, 7), (662, 8)], INSIDE, z=BORE, sides=28))
    for turn in (0, 0.79, 1.57, 2.36, 3.14):
        y, z = math.cos(turn) * 9, math.sin(turn) * 9
        cut(cage, lathe('slot', [(627, 0.6), (629, 1.7), (648, 1.7), (650, 0.6)], INSIDE, y=y, z=BORE + z, sides=12))
    foot = x + 12
    base = slab('sightbase', [(foot, 34), (foot + 40, 34), (foot + 38, 56, 3), (foot + 27, 92, 5), (foot + 26, 101, 1), (foot + 12, 101, 1), (foot + 11, 92, 5), (foot + 2, 56, 3)], -6, 6, DARK, 1.4, 3, 6)
    cut(base, slab('window', [(foot + 10, 62, 3), (foot + 30, 62, 3), (foot + 22, 90, 3), (foot + 16, 90, 3)], -12, 12, DARK, 0, 1, 6))
    bands = [lathe('band', [(at, 10.6), (at + 1, 12.6), (at + 9, 12.6), (at + 10, 10.6)], DARK, z=BORE, sides=40) for at in (foot, foot + 29)]
    ears = [slab('ear', [(foot + 9, 98), (foot + 29, 98), (foot + 26, 117, 4), (foot + 12, 117, 4)], *sorted((way * 5.4, way * 8)), DARK, 0.8, 2) for way in (-1, 1)]
    post = lathe('post', [(99, 3), (102, 3), (102.4, 1.2), (SIGHT, 1.1)], DARK, axis='Z', at=foot + 19, sides=16)
    lug = slab('lug', [(foot + 46, 37), (foot + 72, 37), (foot + 72, 26, 2), (foot + 46, 26, 2)], -4.6, 4.6, DARK, 1, 2)
    loop = strap('loop', [(foot + 8, 32), (foot + 2, 12, 7), (foot + 30, 12, 7), (foot + 24, 32)], 5, 3, DARK, bevel=0.9, curve=6)
    return [ring, guard, cap, pipe, washer, cage, base, *bands, *ears, post, lug, loop]


def handle():
    bar = slab('bar', [(-68, 59, 1), (-30, 59, 1), (-30, 63, 1), (-68, 63, 1)], -6, 6, DARK, 0.6)
    tee = slab('tee', [(-78, 57, 2), (-65, 57, 1), (-65, 65, 1), (-78, 65, 2)], -17.6, 17.6, DARK, 1.4, 2)
    latch = slab('latch', [(-80, 58, 2), (-62, 58, 2), (-62, 64, 2), (-80, 64, 2)], 13, 22, DARK, 1.2, 2)
    cut(latch, *[block('line', (x, x + 1), (20.8, 24), (50, 70), DARK, 0) for x in (-77, -74, -71, -68)])
    return [bar, tee, latch]


def bolt():
    body = lathe('carrier', [(58, 9.6), (104, 9.6), (105, 8), (110, 8), (111, 9.2), (124, 9.2)], BRIGHT, z=BORE + 2, sides=36)
    cut(body, *[block('groove', (x, x + 1.6), (-14, -8.8), (36, 60), DARK, 0) for x in (66, 70, 74, 78)])
    claw = slab('claw', [(100, 46, 1), (122, 46, 1), (122, 51, 1), (100, 51, 1)], -10.6, -6, DARK, 0.6)
    return [body, claw]


def trigger():
    return [slab('blade', [(28, 14, 3), (38, 14, 3), (42, 4, 6), (39.6, -6, 8), (43, -13, 2), (40.4, -14, 1), (34.6, -6, 8), (35, 4, 6), (29, 9, 4)], -3.6, 3.6, DARK, 1.4, 2)]


def magazine():
    body = slab('magbody', [(81, 20), (81, -40), (83.4, -72), (88, -104), (95, -138), (98.6, -152), (144, -142), (140.6, -130), (133, -98), (127.6, -66), (125, -36), (125, 20)], -10.6, 10.6, TIN, 1.8, 3)
    cut(body, block('mouth', (84, 122), (-7, 7), (12, 30), DARK, 0))
    ribs = [slab('rib', [(x, -16), (x + 0.6, -42), (x + 3, -72), (x + 7.6, -104), (x + 14, -134), (x + 18, -133), (x + 11.6, -103), (x + 7, -71.4), (x + 4.6, -41.6), (x + 4, -16)], *sorted((way * 10, way * 11.8)), TIN, 0.7, 2) for x in (89, 102, 115) for way in (-1, 1)]
    floor = slab('floor', [(96.4, -149), (146.6, -138), (145.4, -132, 1), (95.2, -143, 1)], -12, 12, TIN, 1.2, 2)
    return [body, *ribs, floor]


made = {'body': [*lower(), *upper(), *carry(), *stock(), *grip(), *front()], 'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*light(103, -3.4, 21, BRASS, COPPER), *light(103, 3, 17, BRASS, COPPER)]}
marks = {
    'finger': (38 * MM, 0, -4 * MM), 'rightGrip': (-14 * MM, 0, -17 * MM), 'magazine': (103 * MM, 0, 0), 'leftGrip': (256 * MM, 0, 24 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (90 * MM, -17 * MM, 50 * MM), 'sights': (-38 * MM, 0, SIGHT * MM), 'pull': (-90 * MM, 0, 82 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 52 * MM, 'pull': 'over'}
work('m16', made, paints, marks, notes, {'trigger': (34 * MM, 0, 18 * MM)}, {'rounds': 0.6, 'action': 0.8, 'bolt': 0.7}, {'trigger': ('body',), 'body': ('trigger',), 'action': ('body',), 'bolt': (), 'mag': (), 'rounds': ('mag',)})
