import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import timber
from paint import enamel, etched, plain, steel
from shapes import MM, block, cut, lathe, loft, run, slab, strap
from sidearm import both, checkered, slotted
from smithy import work

BORE = 47
MUZZLE = 233
CORE = 34.6
RING = 12.4

pack.clear()
left = etched('left', [('.357 MAGNUM CTG.', 166, 42.6, 5.2)], (132, 37), (200, 49), 1, 20)
right = etched('right', [('SIX INCH  .357', 166, 42.6, 4.6)], (132, 37), (200, 49), -1, 20)
low = etched('low', [('V 21846', 50, 9.4, 3.4)], (34, 6), (66, 13), 1, 20)
shell = enamel('shell', (0.076, 0.082, 0.096), rough=0.27, wear=1.4, ridge=1.6, marks=(left, right))
frame_ = enamel('frame', (0.076, 0.082, 0.096), rough=0.28, wear=1.4, ridge=1.6, marks=(low,))
drum_ = enamel('drum', (0.08, 0.086, 0.1), rough=0.25, wear=1.6, ridge=1.6)
dark = enamel('dark', (0.056, 0.058, 0.064), rough=0.4, wear=1.4, ridge=1.4)
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.58, 0.57, 0.55), rough=0.25, wear=0.7, warm=(0.27, 0.25, 0.22))
wood = timber('wood', (0.19, 0.075, 0.03), (0.075, 0.025, 0.011), axis='z', gloss=0.34, wear=1.0)
check = checkered('check', (0.125, 0.05, 0.021), rough=0.42, pitch=1.5)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
red = plain('red', (0.55, 0.04, 0.02), 0.45, 0.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, frame_, drum_, dark, bright, wood, check, inside, red, brass, copper]
SHELL, FRAME, DRUM, DARK, BRIGHT, WOOD, CHECK, INSIDE, RED, BRASS, COPPER = (paint.material for paint in paints)


def ring(count, turn=0.0):
    return [(math.sin(k / count * math.tau + turn), math.cos(k / count * math.tau + turn)) for k in range(count)]


def frame():
    body = slab('frame', [(-34, 38, 2), (-40, 26, 3), (-41, 16, 5), (-30, 2, 6), (-34, -20), (-16, -30), (4, -8, 6), (14, -2, 5), (70, 4, 4), (78, 10, 2), (82, 14), (82, 58.6, 1), (18, 61, 4), (-18, 53, 5)], -8.2, 8.2, FRAME, 2.6, 4, 7)
    cut(body, slab('window', [(23, 13.6, 2), (68.6, 13.6, 2), (68.6, 55.6, 3), (23, 55.6, 3)], -20, 20, FRAME, 0, 1, 5))
    cut(body, slab('window', [(26, 16), (26, -6), (44, -6), (44, 16)], -4.4, 4.4, INSIDE, 0), slab('cocked', [(-50, 34), (-10, 34), (6, 70), (-50, 70)], -4.4, 4.4, INSIDE, 0))
    cheeks = []
    for way in (-1, 1):
        cheek = lathe('cheek', [(6, 18.6), (12, 19), (18, 20.6), (22.6, 20.8), (23, 20.2)], FRAME, z=CORE, sides=64)
        cut(cheek, slab('half', [(0, 0), (30, 0), (30, 70), (0, 70)], *sorted((way * -30, way * 5)), FRAME, 0), lathe('gate', [(0, 8), (30, 8)], FRAME, y=way * 17, z=CORE + 14, sides=32))
        cheeks.append(cheek)
    seat = block('seat', (12, 23), (-8, 8), (28, 41), FRAME, 1)
    firing = lathe('firing', [(22, 3), (23.4, 3)], BRIGHT, z=CORE + RING, sides=20)
    bow = strap('bow', [(9, 1), (10, -11, 8), (22, -26.6, 10), (52, -26.6, 11), (61, -10, 6), (62, 4)], 9, 2.8, FRAME, bevel=1.1, curve=8)
    cut(body, slab('line', [(-28, 6), (12, 2), (12, 2.5), (-28, 6.5)], -20, -7.9, INSIDE, 0))
    screws = [slotted(x, z, way, 7.9, 2.8, FRAME, INSIDE, 0.7, turn) for x, z, way, turn in ((8, 14, -1, 0.4), (-24, 12, -1, -0.8), (62, 9, -1, 1.1), (26, 5, 1, 0.2))]
    latch = slab('latch', [(-27, 32, 2), (-27, 25, 2), (-14, 22, 3), (-7, 26, 2), (-7, 33, 2)], 7.6, 12.6, DARK, 1.3, 3)
    cut(latch, *[slab('line', [(-25.4 + i * 2, 36), (-24.7 + i * 2, 36), (-24.7 + i * 2, 20), (-25.4 + i * 2, 20)], 12, 20, INSIDE, 0) for i in range(5)])
    return [body, *cheeks, seat, firing, bow, *screws, latch]


def grips():
    rows = [(8, -13, 9, 15), (-6, -13, 14, 21), (-28, -18, 17, 23), (-54, -29, 18, 22), (-82, -44, 19, 25), (-102, -53, 19, 28), (-107, -54, 16, 25)]
    made = [loft('hold', [(*row, 2.8) for row in rows], WOOD, 40, 6, across='Z', bevel=1.6)]
    for way in (-1, 1):
        face = slab('face', [(-22, -34, 8), (-32, -50, 6), (-58, -90, 6), (-36, -96, 6), (-20, -66, 8), (-6, -36, 8)], *sorted((way * 14, way * 19.2)), CHECK, 1.6, 3, 6)
        cut(face, lathe('bare', [(way * 10, 5.6), (way * 24, 5.6)], WOOD, z=-62, axis='Y', at=-34, sides=4))
        made.append(face)
        made.append(slotted(-34, -62, way, 17.8, 3, BRIGHT, INSIDE, 1.2, 0.6 * way))
        made.append(lathe('medal', [(way * 12, 5.2), (way * 17.2, 5.2), (way * 17.8, 4.6), (way * 17.5, 4), (way * 17.5, 0.4)], BRIGHT, z=-21, axis='Y', at=-19, sides=36))
    return made


def barrel():
    body = run('barrel', both([(4, 19.4), (7, 23, 4), (7, 33, 3), (9.2, 43, 4), (9.2, 50, 5), (5, 57.4, 2)]), 80.4, 232, SHELL, 1.6, 3)
    cut(body, slab('rod', [(70, 28.6), (134, 28.6, 2), (140, 34.6, 3), (134, 40.6, 2), (70, 40.6)], -5.4, 20, INSIDE, 0))
    cut(body, lathe('bore', [(150, 5.3), (229.4, 5.3), (234, 8.4)], INSIDE, z=BORE, sides=40))
    for k in range(6):
        turn = math.tau * k / 6
        cut(body, lathe('groove', [(160, 0.9), (240, 0.9)], INSIDE, y=math.cos(turn) * 5.4, z=BORE + math.sin(turn) * 5.4, sides=8))
    rib = run('rib', both([(3.6, 56), (3.6, 65.8, 0.8)]), 78, 230, SHELL, 0.6, 2)
    cut(rib, *[slab('vent', [(89.6 + i * 27, 58.6, 1.4), (106.4 + i * 27, 58.6, 1.4), (103.4 + i * 27, 63.4, 1.4), (92.6 + i * 27, 63.4, 1.4)], -9, 9, INSIDE, 0, 1, 4) for i in range(5)])
    cut(rib, *[block('line', (80 + i * 3.2, 80.9 + i * 3.2), (-6, 6), (65.3, 68), INSIDE, 0) for i in range(38)])
    front = slab('sight', [(202, 65), (229, 65), (222, 73, 1), (214.4, 74, 0.6), (212, 67, 2)], -1.7, 1.7, DARK, 0.4, 2)
    insert = slab('insert', [(213.2, 68), (216, 68), (216, 73), (213.9, 73)], -1.2, 1.2, RED, 0.2)
    inside_ = lathe('breech', [(66.6, 7), (81, 7)], BRIGHT, z=BORE, sides=36)
    cut(inside_, lathe('hole', [(60, 5.2), (90, 5.2)], INSIDE, z=BORE, sides=30))
    return [body, rib, front, insert, inside_]


def rear():
    leaf = slab('leaf', [(-9, 58, 1), (34, 60.4, 1), (34, 64, 1), (-9, 64, 1)], -4.6, 4.6, DARK, 0.6, 2)
    blade = slab('sight', [(-11, 60, 1), (-5, 60, 1), (-5.4, 68, 1), (-6, 70, 0.6), (-10.4, 70, 0.6)], -8.4, 8.4, DARK, 0.6, 2)
    cut(blade, block('notch', (-14, 0), (-2, 2), (66, 76), INSIDE, 0))
    screw = lathe('screw', [(62, 2), (64.4, 2), (64.8, 1.4)], BRIGHT, axis='Z', at=20, sides=20)
    side = lathe('screw', [(-9.4, 1.6), (-8.8, 2.2), (-8, 2.2)], BRIGHT, z=64, axis='Y', at=-8, sides=18)
    return [leaf, blade, screw, side]


def crane():
    arm = slab('arm', [(68.8, 12, 1), (79.6, 12, 2), (79.6, 26, 3), (79, 40, 3), (68.8, 40, 3)], -6.4, 6.4, FRAME, 1.4, 2)
    hinge = lathe('hinge', [(62, 3.8), (79.6, 3.8)], FRAME, y=5.4, z=16, sides=28)
    axle = lathe('axle', [(24, 3.4), (80, 3.4)], BRIGHT, z=CORE, sides=24)
    rod = lathe('rod', [(78, 2.8), (122, 2.8), (123, 4.4), (132.6, 4.4), (134, 3.6), (134.4, 1.2)], BRIGHT, z=CORE, sides=28)
    return [arm, hinge, axle, rod]


def drum():
    body = lathe('drum', [(25, 18), (26, 20.2), (27, 20.6), (62, 20.6), (65.6, 19.6), (68, 17)], DRUM, z=CORE, sides=96)
    cut(body, *[lathe('chamber', [(20, 5.05), (75, 5.05)], INSIDE, y=x * RING, z=CORE + y * RING, sides=30) for x, y in ring(6)])
    cut(body, *[lathe('flute', [(40.6, 0.4), (42, 2.8), (45, 4.6), (49, 5.4), (75, 5.4)], DRUM, y=x * 22.4, z=CORE + y * 22.4, sides=28) for x, y in ring(6, math.pi / 6)])
    cut(body, *[lathe('stop', [(29, 1.8), (35, 1.8)], INSIDE, y=x * 20.6, z=CORE + y * 20.6, sides=14) for x, y in ring(6, 0.25)])
    star = lathe('star', [(23.4, 6.6), (24, 7.2), (26, 7.2)], BRIGHT, z=CORE, sides=36)
    cut(star, *[lathe('bite', [(20, 2), (30, 2)], INSIDE, y=x * 7.4, z=CORE + y * 7.4, sides=12) for x, y in ring(6)])
    return [body, star]


def cases():
    made = []
    for x, y in ring(6):
        at = {'y': x * RING, 'z': CORE + y * RING}
        made.append(lathe('case', [(23.2, 2.4), (23.2, 5), (23.5, 5.5), (24.7, 5.5), (25, 4.8), (54, 4.8), (54.4, 4.2)], BRASS, sides=26, **at))
        made.append(lathe('primer', [(23, 0.5), (23, 1.9), (23.3, 2.2), (24, 2.2)], COPPER, sides=18, **at))
        made.append(lathe('bullet', [(53, 4.5), (57, 4.4), (61, 3.2), (63.4, 1.6), (63.6, 0.3)], COPPER, sides=22, **at))
    return made


def trigger():
    blade = slab('trigger', [(28, 10.6, 1), (35, 10.6, 1), (35.4, 0, 7), (34.2, -9, 7), (39.9, -17, 1.4), (37, -19.1, 1), (29.6, -10, 8), (28.6, 0, 7)], -4, 4, BRIGHT, 1.3, 3)
    return [cut(blade, *[slab('line', [(33.4, z), (44, z), (44, z - 0.6), (33.4, z - 0.6)], -2.8, 2.8, INSIDE, 0) for z in (2, -0.4, -2.8, -5.2, -7.6)])]


def hammer():
    body = slab('hammer', [(-22, 18, 2), (-8, 18, 2), (1.8, 44, 1), (-6, 52, 2), (-14, 50, 3), (-30, 56.7, 2), (-34.2, 54, 1.6), (-22, 42, 5)], -3.7, 3.7, BRIGHT, 1, 2, 5)
    spur = slab('spur', [(-34.2, 54, 1), (-31, 51.6, 1), (-22, 50, 1), (-23, 53.6, 1), (-31, 56.7, 1)], -4.2, 4.2, BRIGHT, 1, 2)
    cut(spur, *[slab('line', [(-33 + i * 1.8, 60), (-32.3 + i * 1.8, 60), (-32.3 + i * 1.8, 55.6 - i * 0.6), (-33 + i * 1.8, 55.6 - i * 0.6)], -6, 6, INSIDE, 0) for i in range(6)])
    return [body, spur]


made = {'body': [*frame(), *grips(), *barrel(), *rear()], 'action': crane(), 'drum': drum(), 'cases': cases(), 'trigger': trigger(), 'hammer': hammer()}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (22 * MM, 24 * MM, 30 * MM), 'sights': (-8 * MM, 0, 70 * MM), 'rightGrip': (-37.5 * MM, -31.2 * MM, -28 * MM), 'finger': (43.4 * MM, -1 * MM, -2.8 * MM)}
notes = {'style': 'revolver', 'long': False}
facts = {
    'butt': 81,
    'poses': {
        'barrel': {'at': [24, 34, 50], 'along': [-0.9, 0.05, 0.5], 'across': [0.1, 1, 0.1]},
        'breech': {'at': [48, 14, -2], 'along': [-0.5, 0.1, 1], 'across': [0.1, 1, 0]},
        'pressed': {'at': [48, 14, 14], 'along': [-0.5, 0.1, 1], 'across': [0.1, 1, 0]},
    },
}
work('python', made, paints, marks, notes, {'trigger': (32 * MM, 0, 8 * MM), 'hammer': (-14 * MM, 0, 20 * MM), 'action': (0, 7 * MM, 16 * MM), 'drum': (0, 0, CORE * MM)}, {'cases': 0.6, 'body': 1, 'drum': 1.2}, {'trigger': ('body',), 'hammer': ('body',), 'body': ('trigger',), 'action': (), 'drum': ('cases',), 'cases': ('drum',)}, facts)
