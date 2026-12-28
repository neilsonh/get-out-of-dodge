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

BORE = 52
REAR, FRONT, MUZZLE = -122, 184, 243

pack.clear()
left = etched('left', [('UZI  SMG  CAL 9mm PARA', 34, 53, 5.4), ('ISRAEL', 34, 44.6, 4.8), ('084312', 126, 36, 4.6)], (-40, 28), (184, 74), 1)
modes = etched('modes', [('A', 10, 24.6, 4.4), ('R', -4, 24.6, 4.4), ('S', -18, 24.6, 4.4)], (-40, 8), (40, 30), 1)
shell = enamel('shell', (0.082, 0.084, 0.08), rough=0.46, wear=1.8, dust=0.8, marks=(left,))
dark = enamel('dark', (0.05, 0.05, 0.05), rough=0.42, wear=1.6, dust=0.4, marks=((*modes, (0.7, 0.7, 0.66)),))
plastic = polymer('plastic', (0.034, 0.033, 0.033), rough=0.46, wear=1.6, dust=0.8)
barrel_ = steel('barrel', (0.1, 0.1, 0.1), rough=0.3, wear=0.8, soft=0.3)
bright = steel('bright', (0.33, 0.325, 0.315), bare=(0.52, 0.51, 0.49), rough=0.26, wear=0.7, warm=(0.22, 0.2, 0.18))
tin = steel('tin', (0.12, 0.118, 0.115), rough=0.36, wear=1.1, warm=(0.14, 0.125, 0.11), grime=0.9)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, dark, plastic, barrel_, bright, tin, brass, copper]
SHELL, DARK, PLASTIC, BARREL, BRIGHT, TIN, BRASS, COPPER = (paint.material for paint in paints)


def both(half):
    return [(-y, z) for y, z in half[::-1]] + half


def extruded(name, spots, half, paint):
    mesh = bmesh.new()
    bridge(mesh, [[(x, y + math.copysign(grow, y), z + (grow if z > 60 else -grow)) for y, z in both(half)] for x, grow in spots])
    return place(name, mesh, paint)


def receiver():
    tub = extruded('tub', [(REAR, -0.6), (REAR + 0.8, 0), (FRONT - 0.8, 0), (FRONT, -0.6)], [(19.8, 74.5), (20.5, 73.6), (20.5, 31.5), (19.8, 29.6), (18, 29)], SHELL)
    cut(tub, slab('port', [(34, 47, 3), (92, 47, 3), (92, 67, 3), (34, 67, 3)], -30, -6, DARK, 0))
    made = [tub]
    for way in (-1, 1):
        def press(ahead, far, z, tall):
            made.append(slab('press', [(ahead, z, tall / 2), (far, z, tall / 2), (far, z + tall, tall / 2), (ahead, z + tall, tall / 2)], *sorted((way * 19, way * 22.5)), SHELL, 1.3, 3))
        for z in (36.5, 48, 59.5):
            press(REAR + 12, -26 if z < 50 or way > 0 else 10, z, 5.4)
        press(108, 172, 60, 5.4)
        press(108 if way < 0 else 148, 172, 48.5, 5.4)
        made += [rivet('weld', x, z, way, 20.4, 1.8, SHELL, 0.35) for x, z in ((-22, 34), (4, 34), (30, 34), (72, 34), (100, 34), (178, 40), (178, 66))]
    back = run('back', [(-17.6, 32, 3), (17.6, 32, 3), (17.6, 71.6, 3), (-17.6, 71.6, 3)], REAR - 2, REAR + 1, SHELL, 0.9, 2)
    cut(back, run('dish', [(-14.4, 62, 2), (14.4, 62, 2), (14.4, 69, 2), (-14.4, 69, 2)], REAR - 6, REAR - 0.8, SHELL, 0))
    made += [back, run('press', [(-10.6, 64, 1.4), (10.6, 64, 1.4), (10.6, 67, 1.4), (-10.6, 67, 1.4)], REAR - 2.2, REAR, SHELL, 0.7, 2)]
    for y in (-15.4, 15.4):
        made += [lathe('stud', [(REAR - 3.2, 1.6), (REAR - 2.8, 2.2), (REAR - 1, 2.4)], BRIGHT, y=y, z=z, sides=16) for z in (38, 57)]
    lip = strap('lip', [(33, 46), (93, 46)], 2, 1.6, SHELL, y=-20.8, bevel=0.5)
    return [*made, lip]


def cover():
    half = [(3.6, 83.2), (6.4, 83.2), (8.6, 81.6), (14, 80), (17.6, 77.6), (19.6, 74.6), (19.6, 72.6)]
    lid = extruded('cover', [(REAR + 6, -0.6), (REAR + 7, 0), (FRONT - 9, 0), (FRONT - 8, -0.6)], half, SHELL)
    cut(lid, slab('slot', [(12, 90), (12, 70), (104, 70), (104, 90)], -3.8, 3.8, DARK, 0))
    ribs = [slab('ridge', [(-88, 80.6), (0, 80.6), (0, 84.4, 2), (-88, 84.4, 2)], *sorted((way * 6.6, way * 9.4)), SHELL, 0.9, 2) for way in (-1, 1)]
    ribs += [slab('ridge', [(112, 80.6), (150, 80.6), (150, 84.4, 2), (112, 84.4, 2)], *sorted((way * 6.6, way * 9.4)), SHELL, 0.9, 2) for way in (-1, 1)]
    ribs += [block('cross', (x, x + 3), (-5.4, 5.4), (82, 84.6), SHELL, 0.6) for x in range(-84, -4, 8)]
    under = block('under', (4, 112), (-5, 5), (73, 77.6), DARK, 0)
    catch = slab('catch', [(REAR + 1, 74), (REAR + 14, 74), (REAR + 13, 82, 2), (REAR + 3, 81, 2)], -8, 8, DARK, 1.2, 2)
    cut(catch, *[block('line', (REAR, REAR + 9), (y, y + 1.2), (80.2, 84), DARK, 0) for y in (-6, -3.6, -1.2, 1.2, 3.6)])
    return [lid, *ribs, under, catch]


def sights():
    made = []
    for ahead, tall in ((REAR + 8, 100), (156, 100)):
        made.append(slab('base', [(ahead, 75), (ahead + 26, 75), (ahead + 25, 84, 1), (ahead + 1, 84, 1)], -13.4, 13.4, SHELL, 1, 2))
        for way in (-1, 1):
            made.append(slab('ear', [(ahead + 1, 80), (ahead + 25, 80), (ahead + 21, tall - 4, 5), (ahead + 15, tall + 1, 5), (ahead + 9, tall + 1, 5), (ahead + 4, tall - 5, 5)], *sorted((way * 10.8, way * 13.4)), SHELL, 0.8, 2))
            made.append(rivet('pin', ahead + 13, 87, way, 13.3, 2.4, BRIGHT, 0.7))
    leaf = lathe('leaf', [(-103, 6.8), (-100.4, 6.8)], DARK, z=94, sides=28)
    cut(leaf, lathe('eye', [(-112, 4.6), (-92, 4.6)], DARK, z=94, sides=26))
    stem = slab('stem', [(-103, 82), (-100.4, 82), (-100.4, 88.6), (-103, 88.6)], -4, 4, DARK, 0.4)
    post = lathe('post', [(83, 3.4), (86.4, 3.2), (86.8, 1.5), (93.6, 1.1), (94, 0.8)], DARK, axis='Z', at=169, sides=18)
    return [*made, leaf, stem, post]


def grip():
    house = slab('house', [(-52, 31), (-52, 17, 5), (-34, 11, 6), (26, 11), (84, 13, 3), (88, 31)], -16.4, 16.4, DARK, 1.6, 2)
    hilt = loft('hilt', [(z, x, wide, deep, power) for z, x, wide, deep, power in ((13, -2, 15.4, 25, 5), (10, -2, 16.4, 26, 5), (0, -2, 16.6, 25.6, 4.6), (-20, -2.4, 16.8, 25.2, 4.4), (-60, -3, 16.8, 25.2, 4.4), (-82, -3, 17, 25.8, 4.6), (-90, -3, 17.4, 26.6, 5), (-93, -3, 16.4, 25.6, 5))], PLASTIC, 40, 4, across='Z')
    cut(hilt, block('hollow', (-19, 17), (-12.6, 12.6), (-110, -78), DARK, 0))
    for way in (-1, 1):
        cut(hilt, *[slab('groove', [(-21, z), (16, z), (16, z + 2.1), (-21, z + 2.1)], *sorted((way * 15.5, way * 26)), PLASTIC, 0) for z in range(-76, 2, 6)])
    shoe = slab('shoe', [(-24, -88), (22, -88), (22, -95, 1.6), (-24, -95, 1.6)], -15, 15, DARK, 1.2, 2)
    cut(shoe, block('hollow', (-19, 17), (-12.6, 12.6), (-110, -70), DARK, 0))
    safety = slab('safety', [(-26, 8), (-31.4, 5, 3), (-31.6, -34, 3), (-26, -44)], -7.4, 7.4, DARK, 1.8, 2)
    bow = strap('bow', [(23, -28), (52, -27, 11), (72, -14, 11), (77, 14)], 12, 2.5, DARK, bevel=0.8, curve=7)
    slide = slab('slide', [(-9, 14.6, 2), (3, 14.6, 2), (3, 20.4, 2), (-9, 20.4, 2)], 16, 20.6, DARK, 1, 2)
    cut(slide, *[slab('line', [(x, 12), (x + 1.1, 12), (x + 1.1, 24), (x, 24)], 20, 24, DARK, 0) for x in (-6.5, -3.5, -0.5)])
    release = slab('release', [(-22, -78, 2), (-12, -78, 2), (-12, -90, 3), (-22, -90, 3)], 16.4, 19.6, DARK, 1, 2)
    pins = [lathe('pin', [(-17.4, 2.3), (-17, 3.2), (17, 3.2), (17.4, 2.3)], BRIGHT, z=z, axis='Y', at=x, sides=18) for x, z in ((-42, 23), (76, 22))]
    return [house, hilt, shoe, safety, bow, slide, release, *pins]


def front():
    hand = loft('hand', [(x, z, wide, tall, power) for x, z, wide, tall, power in ((90, 28, 19, 16, 4), (92, 28, 21, 18, 4), (98, 27, 22.4, 20, 4), (124, 26.4, 22.8, 20.8, 4), (156, 27, 22.4, 20, 4), (164, 28, 21, 18, 4), (166, 28.4, 19, 16, 4))], PLASTIC, 40, 4)
    for way in (-1, 1):
        cut(hand, *[slab('groove', [(98, z, 1), (158, z, 1), (158, z + 2.4, 1), (98, z + 2.4, 1)], *sorted((way * 20.6, way * 30)), PLASTIC, 0) for z in (15, 21, 27, 33, 39)])
    mesh = bmesh.new()
    bridge(mesh, [[(x, math.cos(a) * (r + (grow if k % 2 else 0)), BORE + math.sin(a) * (r + (grow if k % 2 else 0))) for k in range(48) for a in (math.tau * k / 48,)] for x, r, grow in ((183, 16, 0), (188, 16, 0), (188.6, 16.6, 0.9), (203, 16.6, 0.9), (204, 15.6, 0), (207, 13.4, 0), (207.4, 9, 0))])
    nut = place('nut', mesh, DARK)
    pipe = lathe('barrel', [(200, 9.4), (212, 9.4), (213, 8.6), (241, 7.8), (242.4, 7.2), (MUZZLE, 6.2)], BARREL, z=BORE, sides=30)
    cut(pipe, lathe('bore', [(222, 4.5), (241.6, 4.5), (244, 5.8)], DARK, z=BORE, sides=22))
    spring = slab('latch', [(170, 30), (188, 32), (190, 37, 1), (186, 38), (170, 38)], -5, 5, DARK, 0.8, 2)
    return [hand, nut, pipe, spring]


def stock():
    made = [slab('hinge', [(REAR - 9, 33, 4), (REAR + 2, 33), (REAR + 2, 60), (REAR - 9, 60, 4)], -13, 13, DARK, 1.6, 2), lathe('pivot', [(-18.6, 3), (-18, 4.4), (18, 4.4), (18.6, 3)], BRIGHT, z=46, axis='Y', at=REAR - 6, sides=20)]
    for way in (-1, 1):
        made.append(slab('strut', [(REAR - 1, 51.6, 4), (REAR - 78, 45, 3), (REAR - 78, 34, 3), (REAR - 1, 39.6, 4)], *sorted((way * 14.4, way * 17.4)), SHELL, 0.9, 2))
        rear = slab('strut', [(REAR - 68, 45.6, 4), (REAR - 184, 34, 4), (REAR - 184, 21.6, 4), (REAR - 68, 33, 4)], *sorted((way * 11, way * 14)), SHELL, 0.9, 2)
        cut(rear, slab('slit', [(REAR - 86, 39.4, 2), (REAR - 164, 31.4, 2), (REAR - 164, 27, 2), (REAR - 86, 35, 2)], *sorted((way * 8, way * 20)), SHELL, 0))
        made += [rear, rivet('joint', REAR - 73, 39.5, way, 17.2, 4.2, BRIGHT, 1.1)]
    plate = strap('plate', [(REAR - 176, 52), (REAR - 186, 44, 8), (REAR - 187, -14, 10), (REAR - 178, -30)], 31, 3.2, SHELL, bevel=1.1, curve=6)
    cross = lathe('cross', [(-14.6, 4), (14.6, 4)], DARK, z=28, axis='Y', at=REAR - 179, sides=20)
    rib = slab('rib', [(REAR - 184, 36, 2), (REAR - 181, 36), (REAR - 181, -16), (REAR - 184, -16, 2)], -6, 6, SHELL, 0.8)
    return [*made, plate, cross, rib]


def handle():
    stem = slab('stem', [(76, 78), (90, 78), (90, 87), (76, 87)], -3.2, 3.2, DARK, 0.6)
    knob = lathe('knob', [(85.6, 6.4), (86.6, 8.4), (90, 8.8), (92.6, 9.6), (97, 9.6), (98.4, 8.4), (98.7, 2)], DARK, axis='Z', at=83, sides=32)
    cut(knob, slab('notch', [(60, 91), (110, 91), (110, 104), (60, 104)], -2.8, 2.8, DARK, 0))
    return [stem, knob]


def bolt():
    body = slab('bolt', [(28, 44, 1), (98, 44, 1), (98, 69, 2), (28, 69, 2)], -17.6, 10, BRIGHT, 1.2, 2)
    cut(body, block('claw', (72, 104), (-20, -15.6), (54, 58), DARK, 0))
    return [body, block('extractor', (74, 97), (-17.8, -15), (54.4, 57.6), DARK, 0.5)]


def trigger():
    return [slab('blade', [(37, 20, 3), (47, 20, 3), (51, 7, 6), (49, -6, 9), (53.4, -18, 2), (50.6, -19.4, 1), (44.6, -7, 8), (45, 5, 6), (38, 13, 4)], -4.6, 4.6, DARK, 1.3, 2)]


def magazine():
    mesh = bmesh.new()
    half = [(3, 16), (9.4, 15.6), (11, 13.6), (11, 6.6), (10, 5.4), (10, -5.4), (11, -6.6), (11, -13.8), (9.8, -16), (3, -16.6)]
    outline = half + [(-y, x) for y, x in half[::-1]]
    bridge(mesh, [[(x - 1, y * grow, z) for y, x in outline] for z, grow in ((26, 0.8), (18, 1), (-184, 1))])
    body = place('magbody', mesh, TIN)
    cut(body, slab('mouth', [(-14, 40), (12, 40), (12, 16), (-14, 16)], -7.4, 7.4, DARK, 0))
    for way in (-1, 1):
        cut(body, *[lathe('hole', [(way * 6, 2), (way * 14, 2)], DARK, z=z, axis='Y', at=-1, sides=12) for z in range(-172, 10, 22)])
    floor = slab('floor', [(-20, -183, 1), (18, -183, 1), (19, -189, 1.6), (-21, -189, 1.6)], -13, 13, TIN, 1.2, 2)
    return [body, floor, lathe('boss', [(-190, 3), (-189, 3.6), (-188, 3.6)], TIN, axis='Z', at=-1, sides=16), block('follower', (-13, 11), (-7, 7), (14, 17.4), DARK, 1)]


made = {
    'body': [*receiver(), *cover(), *sights(), *grip(), *front(), *stock()],
    'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*pistol(-1, -2.4, 26, BRASS, COPPER), *pistol(-1, 2.8, 21.4, BRASS, COPPER)],
}
marks = {
    'finger': (57 * MM, 0, -5 * MM), 'rightGrip': (-3 * MM, 0, -20 * MM), 'magazine': (-1 * MM, 0, -80 * MM), 'leftGrip': (126 * MM, 0, 6 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (62 * MM, -21 * MM, 57 * MM),
    'sights': (-102 * MM, 0, 94 * MM), 'pull': (81 * MM, 0, 111 * MM),
}
notes = {'style': 'gas', 'long': True, 'low': True, 'stroke': 52 * MM, 'pull': 'over'}
work('uzi', made, paints, marks, notes, {'trigger': (42 * MM, 0, 18 * MM)}, {'action': 0.9, 'rounds': 0.6, 'bolt': 0.8}, {'trigger': ('body',), 'bolt': ('body',), 'body': ('trigger',)})
