import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from shapes import MM, block, cut, lathe, rivet, run, slab, strap
from sidearm import checkered, combed, stack
from smithy import work

BORE = 44
MUZZLE = 139
LEAN = 0.36

pack.clear()
left = etched('left', [('17   9x19', 92, 42, 5.4)], (62, 34), (122, 49), 1, 20)
right = etched('right', [('BXR 417', 100, 40, 4)], (80, 36), (120, 46), -1, 20)
low = etched('low', [('BXR 417', 96, 19.4, 3)], (80, 17), (112, 24), 1, 20)
shell = enamel('shell', (0.086, 0.087, 0.09), rough=0.4, wear=1.6, ridge=1.8, marks=(left, right))
frame_ = polymer('frame', (0.034, 0.034, 0.0335), rough=0.62, grain=1.3, wear=1.1, marks=(low,))
pebbled = checkered('pebbled', (0.03, 0.03, 0.0295), rough=0.66, pitch=1.9, lean=math.pi / 4, deep=0.7)
dark = steel('dark', (0.1, 0.1, 0.1), rough=0.4, wear=1.2)
bright = steel('bright', (0.3, 0.297, 0.29), bare=(0.52, 0.51, 0.5), rough=0.3, wear=0.8, warm=(0.2, 0.19, 0.17))
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.5)
white = plain('white', (0.7, 0.7, 0.66), 0.5, 0.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, frame_, pebbled, dark, bright, inside, white, brass, copper]
SHELL, FRAME, PEBBLED, DARK, BRIGHT, INSIDE, WHITE, BRASS, COPPER = (paint.material for paint in paints)


def frame():
    body = slab('frame', [(-48, 29), (-51, 24, 2), (-60, 18, 3), (-52, 11, 5), (-43, 0, 8), (-48, -26, 8), (-62, -62, 12), (-75, -100, 3), (-27, -110, 3), (-14, -64, 5), (-15, -58, 4), (-7, -38, 5), (-9, -34, 4), (2, -8, 4), (12, 3, 5), (18, 8, 3), (66, 8, 3), (72, 13, 2), (128, 14, 2), (130, 29)], -13.5, 13.5, FRAME, 3.4, 4, 6)
    cut(body, slab('well', [(-57, -84), (-68, -116), (-32, -120), (-24, -84)], -10.3, 10.3, INSIDE, 0))
    cut(body, slab('window', [(24, 20), (24, 2), (44, 2), (44, 20)], -5.2, 5.2, INSIDE, 0))
    cut(body, slab('trough', [(56, 24), (126, 24), (126, 40), (56, 40)], -9.4, 9.4, INSIDE, 0))
    for way in (-1, 1):
        cut(body, slab('rail', [(84, 15.6), (134, 15.6), (134, 19.2), (84, 19.2)], *sorted((way * 11.3, way * 18)), INSIDE, 0, 1))
        cut(body, slab('thumb', [(-34, 9, 5), (-30, 19, 5), (-4, 17, 6), (-2, 6, 6), (-22, 2, 6)], *sorted((way * 12.5, way * 20)), FRAME, 0.4, 2, 6))
    cut(body, block('rail', (103, 107.4), (-20, 20), (10, 16.6), INSIDE, 0))
    cut(body, *[slab('groove', [(-90, -38 - i * 5), (-50 - i * 1.75, -36.8 - i * 5), (-50 - i * 1.75, -38.6 - i * 5), (-90, -39.8 - i * 5)], -8.4, 8.4, FRAME, 0) for i in range(12)])
    cut(body, *[slab('groove', [(-12.4 - i * 1.7, -44 - i * 4), (6, -40 - i * 4), (6, -41.4 - i * 4), (-12.4 - i * 1.7, -45.4 - i * 4)], -8, 8, FRAME, 0) for i in range(4)])
    bow = strap('bow', [(5, 7), (7, -7, 8), (20, -17.4, 9), (52, -17.4, 7), (68, -11.6, 5), (68, 11)], 11.4, 3.4, FRAME, bevel=1.2, curve=8)
    hook = slab('hook', [(63, -13, 2), (70.6, -11, 2), (70.6, -5, 2), (66, -5, 1)], -5.8, 5.8, FRAME, 0.8, 2)
    cut(hook, *[block('line', (69.8, 74), (-8, 8), (z, z + 0.7), INSIDE, 0) for z in (-10, -8.4, -6.8)])
    return [body, bow, hook]


def fittings():
    made = []
    for way in (-1, 1):
        spread = lambda a, b: sorted((way * a, way * b))
        made.append(slab('face', [(-41, -14, 4), (-60.4, -92, 4), (-34, -98, 4), (-18.6, -58, 4), (-13, -38, 5), (-10, -15, 6)], *spread(12, 14.3), PEBBLED, 0.7, 2, 6))
        made += [rivet('pin', x, z, way, 13.4, 1.9, DARK, 0.4) for x, z in ((30, 21), (22, 17), (-40, 20))]
        tab = slab('tab', [(20.6, 22.6, 1), (27.4, 22.6, 1), (27.4, 27.6, 1), (20.6, 27.6, 1)], *spread(12.6, 14.4), DARK, 0.4)
        made.append(cut(tab, *[block('line', (18, 30), tuple(spread(14.1, 16)), (z, z + 0.5), INSIDE, 0) for z in (24, 25.4)]))
    lever = slab('lever', [(-9, 25.4, 1.4), (-6, 21, 2), (0, 19.4, 2), (12, 20.4, 2), (16, 23, 1), (16, 26, 1), (0, 26.4, 1)], 12.6, 14.8, DARK, 0.7, 2)
    made.append(cut(lever, *[block('line', (x, x + 0.6), (14.3, 18), (18, 30), INSIDE, 0) for x in (-5, -3.4, -1.8, -0.2, 1.4)]))
    catch = slab('catch', [(3, -5.4, 1.4), (13, -4, 1.4), (13.6, 1, 1.4), (4, 0.6, 1.4)], 12.6, 15.2, FRAME, 0.8, 2)
    made.append(cut(catch, *[slab('line', [(1, z), (16, z + 1.6), (16, z + 2.1), (1, z + 0.5)], 14.6, 18, INSIDE, 0) for z in (-4.4, -3, -1.6)]))
    made.append(block('plate', (84, 100), (-6, 6), (12.9, 14.6), BRIGHT, 0.6))
    return made


def barrel():
    pipe = lathe('barrel', [(20, 8), (60, 8), (62, 6.8), (MUZZLE - 1.4, 6.8), (MUZZLE - 0.6, 6.5), (MUZZLE, 5.8)], BRIGHT, z=BORE, sides=40)
    hood = slab('hood', [(22, 38), (56, 38), (56, 58.2, 1), (22, 58.2, 1)], -8.2, 8.2, DARK, 1.4, 3)
    cut(pipe, lathe('bore', [(66, 4.5), (MUZZLE - 1.6, 4.5), (MUZZLE + 1, 5.6)], INSIDE, z=BORE, sides=6))
    rod = lathe('rod', [(56, 4), (122, 4)], DARK, z=33.4, sides=20)
    return [pipe, hood, rod]


def slide():
    shape = [(12.8, 29.4), (12.8, 53.6, 1.6), (8.7, 59, 1.4), (-8.7, 59, 1.4), (-12.8, 53.6, 1.6), (-12.8, 29.4)]
    body = run('slide', shape, -50, 137, SHELL, 0.7, 2)
    cut(body, lathe('tunnel', [(16, 8.6), (130, 8.6), (131, 7.2), (142, 7.2)], INSIDE, z=BORE, sides=40))
    cut(body, lathe('spring', [(56, 6), (146, 6)], INSIDE, z=33.4, sides=36), block('under', (-60, 58), (-9.4, 9.4), (24, 37), INSIDE, 0))
    cut(body, slab('port', [(22, 43, 1.4), (56, 43, 1.4), (56, 70), (22, 70)], -20, 6, INSIDE, 0, 1, 5))
    combed(body, [-45.6 + i * 3.2 for i in range(8)], 1.5, 32, 53.4, 12.8, 0.8, SHELL)
    for way in (-1, 1):
        cut(body, slab('nose', [(130, 26), (141, 26), (141, 62), (136, 62)], *sorted((way * 11.8, way * 20)), SHELL, 0))
    lip = lathe('lip', [(136.4, 8.6), (138, 8.2), (138, 7.1)], SHELL, z=BORE, sides=44)
    cut(lip, lathe('hole', [(130, 7.1), (142, 7.1)], INSIDE, z=BORE, sides=40))
    plug = lathe('plug', [(118, 5.6), (138, 5.6), (138.4, 5)], FRAME, z=33.4, sides=32)
    cut(plug, lathe('dimple', [(136.6, 2.4), (142, 3)], INSIDE, z=33.4, sides=24))
    back = slab('back', [(-50.6, 31, 1), (-49, 31, 1), (-49, 57, 1), (-50.6, 57, 1)], -8.4, 8.4, FRAME, 0.6, 2)
    claw = slab('claw', [(6, 48.8, 1), (22.4, 48.8, 1), (22.4, 53, 1), (6, 53, 1)], -13.6, -10, DARK, 0.6)
    front = slab('sight', [(122, 58), (130, 58), (129, 65, 0.8), (122.8, 65, 0.8)], -2.2, 2.2, FRAME, 0.4, 2)
    dot = lathe('dot', [(121.8, 1.3), (122.5, 1.3)], WHITE, z=62.4, sides=20)
    rear = slab('sight', [(-44, 58, 1), (-35, 58, 1), (-37, 63.4, 1.4), (-40, 64.8, 1), (-44, 64.8, 0.8)], -10, 10, FRAME, 0.7, 2)
    cut(rear, block('notch', (-50, -30), (-2.4, 2.4), (61.4, 70), INSIDE, 0))
    outline = [block('line', (-44.4, -43.8), (y - 0.4, y + 0.4), (60.6, 64.2), WHITE, 0) for y in (-3, 3)] + [block('line', (-44.4, -43.8), (-3.4, 3.4), (60.2, 61), WHITE, 0)]
    return [body, lip, plug, back, claw, front, dot, rear, *outline]


def magazine():
    box = slab('box', [(-26, 23), (-31, 2), (-64, -106), (-34, -114), (-8, 0), (-3, 20), (-10, 23)], -10, 10, FRAME, 2.2, 3)
    cut(box, slab('mouth', [(-24, 12), (-6, 9), (-2, 30), (-25, 30)], -5.6, 5.6, INSIDE, 0))
    for i in range(5):
        cut(box, lathe('hole', [(-14, 1.5), (-9, 1.5)], WHITE, z=-24 - i * 14, axis='Y', at=-36 - i * 4.1, sides=18))
    foot = slab('foot', [(-79, -100, 2), (-80.6, -108, 2), (-28, -119.6, 2), (-25, -111, 2)], -13.5, 13.5, FRAME, 2.2, 3)
    cut(foot, *[slab('line', [(-77, -104), (-30, -114.6), (-30, -115.4), (-77, -104.8)], *sorted((way * 13, way * 20)), INSIDE, 0) for way in (-1, 1)])
    return [box, foot]


def trigger():
    blade = slab('trigger', [(29.6, 15.5, 1), (37, 15.5, 1), (37.6, 6, 6), (36.6, -2, 6), (40.2, -11, 1.4), (37.4, -12.2, 1), (32, -3, 7), (31.2, 6, 5)], -4.5, 4.5, FRAME, 1.3, 3)
    cut(blade, block('slot', (28, 44), (-1.8, 1.8), (-7.6, 8), INSIDE, 0))
    inner = slab('inner', [(33, 8, 1), (38.4, 8, 1), (38.6, 5, 5), (37.6, -2, 5), (39.6, -7, 1), (36, -7.4, 1), (33, -1, 5)], -1.4, 1.4, DARK, 0.6, 2)
    return [blade, inner]


made = {
    'body': [*frame(), *fittings(), *barrel()], 'action': slide(), 'trigger': trigger(), 'mag': magazine(),
    'rounds': stack((-21, 1), (-15, 21), LEAN, 3, 5, BRASS, COPPER, split=2.6, scale=0.94, long=0.9),
}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': (140 * MM, 0, BORE * MM), 'ejection': (39 * MM, -14 * MM, 52 * MM), 'sights': (-40 * MM, 0, 65.4 * MM), 'pull': (-22 * MM, 0, 82 * MM), 'rightGrip': (-46.4 * MM, -28.4 * MM, -28 * MM), 'finger': (44.4 * MM, -1 * MM, 3.1 * MM), 'magazine': (-20 * MM, 0 * MM, 0 * MM)}
notes = {'style': 'slide', 'long': False, 'low': True, 'stroke': 38 * MM, 'pull': 'over'}
facts = {'butt': 80.6}
work('glock', made, paints, marks, notes, {'trigger': (34 * MM, 0, 16 * MM)}, {'mag': 0.7, 'rounds': 0.6, 'body': 1, 'action': 1.15}, {'trigger': ('body',), 'body': ('trigger', 'action'), 'action': (), 'mag': ('rounds',), 'rounds': ('mag',)}, facts)
