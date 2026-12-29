import math
import sys
from pathlib import Path

import bmesh
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from shapes import MM, block, bridge, cut, lathe, loft, place, rivet, run, slab, strap
from sidearm import checkered, slotted
from smithy import work

BORE = 60
DISH, RIM = 158, 200
CELL = 101

pack.clear()
words = etched('words', [('SPACE HEATER', 21, 63.6, 5.6), ('120 V. A.C.   1500 WATTS', 21, 58.2, 3.3), ('KEEP CLEAR OF CURTAINS', 21, 53.4, 2.9)], (-8, 50), (50, 76), 1, 24)
warning = etched('warning', [('CAUTION', 21, 63.4, 5.6), ('FRONT IS HOT', 21, 57.6, 4.2), ('SER. 61-04417', 21, 53, 2.9)], (-8, 50), (50, 76), -1, 24)
cream = enamel('cream', (0.66, 0.565, 0.4), rough=0.3, wear=1.5, under=(0.16, 0.13, 0.11), ridge=2.6, dust=0.35)
brown = enamel('brown', (0.115, 0.05, 0.026), rough=0.34, wear=1.4, under=(0.4, 0.37, 0.33), dust=0.4)
chrome = steel('chrome', (0.47, 0.465, 0.455), bare=(0.66, 0.65, 0.63), rough=0.17, wear=0.5, warm=(0.33, 0.3, 0.26), brush=0.15)
scorched = steel('scorched', (0.3, 0.255, 0.235), bare=(0.5, 0.46, 0.42), rough=0.34, wear=0.7, warm=(0.17, 0.105, 0.14))
copper_ = steel('copper', (0.78, 0.33, 0.155), bare=(0.9, 0.5, 0.29), rough=0.2, wear=0.7, warm=(0.42, 0.13, 0.075), brush=0.8)
brass_ = steel('brass', (0.6, 0.42, 0.15), bare=(0.78, 0.6, 0.3), rough=0.3, wear=0.8, warm=(0.34, 0.2, 0.07), marks=(words, warning))
dark = steel('dark', (0.095, 0.094, 0.092), rough=0.38, wear=1.1)
bakelite = checkered('bakelite', (0.085, 0.026, 0.014), rough=0.36, pitch=1.9, lean=math.pi / 4)
smooth = polymer('smooth', (0.075, 0.023, 0.013), rough=0.3, grain=0.3, wear=0.8)
clay = polymer('clay', (0.6, 0.56, 0.49), rough=0.58, grain=0.7, wear=0.4, dust=0.5)
cloth = polymer('cloth', (0.21, 0.135, 0.06), rough=0.9, grain=1.4, wear=0.3, dust=0.4)
inside = plain('inside', (0.016, 0.016, 0.016), 0.6, 0.6)
lit = plain('lit', (1.0, 0.24, 0.035), 0.7, 0.0)
paints = [cream, brown, chrome, scorched, copper_, brass_, dark, bakelite, smooth, clay, cloth, inside, lit]
CREAM, BROWN, CHROME, SCORCHED, COPPER, BRASS, DARK, BAKELITE, SMOOTH, CLAY, CLOTH, INSIDE, LIT = (paint.material for paint in paints)


def sweep(name, path, thick, paint, sides=8):
    mesh = bmesh.new()
    spots = [Vector(spot) for spot in path]
    side = Vector((0, 1, 0))
    rings = []
    for i, spot in enumerate(spots):
        ahead = (spots[min(i + 1, len(spots) - 1)] - spots[max(i - 1, 0)]).normalized()
        side = (side - ahead * side.dot(ahead)).normalized()
        over = ahead.cross(side)
        rings.append([spot + (side * math.cos(turn) + over * math.sin(turn)) * thick for turn in (k / sides * math.tau for k in range(sides))])
    bridge(mesh, rings)
    return place(name, mesh, paint)


def hoop(name, line, paint, sides=88):
    mesh = bmesh.new()
    rows = [[mesh.verts.new((x, far * math.cos(turn), BORE + far * math.sin(turn))) for turn in (i / sides * math.tau for i in range(sides))] for x, far in line]
    for one, two in zip(rows, [*rows[1:], rows[0]]):
        for i in range(sides):
            mesh.faces.new((one[i], one[(i + 1) % sides], two[(i + 1) % sides], two[i]))
    return place(name, mesh, paint)


def coil(name, start, end, first, last, turns, thick, paint=LIT, axis='X', at=0, fine=18, sides=7):
    path = []
    for k in range(int(turns * fine) + 1):
        share = k / (turns * fine)
        along, far, turn = start + (end - start) * share, first + (last - first) * share, k / fine * math.tau
        a, b = far * math.cos(turn), far * math.sin(turn)
        path.append((along, a, BORE + b) if axis == 'X' else (at + a, b, along))
    return sweep(name, path, thick, paint, sides)


def shell():
    line = [(-60, 16), (-57, 20.6), (-48, 23.6), (-32, 26), (-10, 27.2), (14, 27), (40, 25.4), (62, 22.8), (76, 20.4), (78, 19)]
    body = lathe('shell', line, CREAM, z=BORE, sides=72)
    cut(body, slab('foot', [(-80, 20), (90, 20), (90, 33.6), (-80, 33.6)], -40, 40, CREAM, 0))
    made = [body]
    for x, r in ((-49.4, 24), (57, 24.4)):
        made.append(lathe('band', [(x - 2.4, r - 1.2), (x - 1.8, r + 0.5), (x, r + 1.1), (x + 1.8, r + 0.4), (x + 2.4, r - 1.4)], CHROME, z=BORE, sides=72))
    for way in (-1, 1):
        side = lambda a, b: sorted((way * a, way * b))
        made.append(slab('seat', [(-10, 48.6, 3), (52, 48.6, 3), (52, 73.4, 3), (-10, 73.4, 3)], *side(21, 27.7), CREAM, 1.2, 3, 5))
        made.append(slab('plate', [(-7.4, 51, 2), (49.4, 51, 2), (49.4, 74 - 2.8, 2), (-7.4, 74 - 2.8, 2)], *side(27, 28.7), BRASS, 0.4, 2, 5))
        made += [rivet('stud', x, z, way, 28.4, 1.1, CHROME, 0.7) for x in (-4.9, 46.9) for z in (53.4, 68.8)]
    return made


def dial():
    made = [lathe('skirt', [(24, 11.4), (27.4, 11.4), (28.4, 10.4)], CHROME, z=62, axis='Y', at=-29, sides=48)]
    knob = lathe('knob', [(27, 8.8), (34, 8.2), (35.4, 7), (35.6, 2)], SMOOTH, z=62, axis='Y', at=-29, sides=40)
    for k in range(14):
        turn = k / 14 * math.tau
        cut(knob, lathe('flute', [(29, 1.1), (40, 1.1)], SMOOTH, z=62 + 9 * math.sin(turn), axis='Y', at=-29 + 9 * math.cos(turn), sides=10))
    made += [knob, slab('hand', [(-29.8, 63), (-28.2, 63), (-28.6, 69.4), (-29.4, 69.4)], 35.2, 36, CLAY, 0.2)]
    made.append(slotted(-29, 62, -1, 25.6, 6, CHROME, INSIDE, 1.6, 0.5))
    return made


def fins():
    made = [lathe('core', [(74, 15), (120, 13)], SCORCHED, z=BORE, sides=48)]
    for k in range(7):
        x, r = 81 + k * 5.6, 24.4 - k * 0.85
        made.append(lathe('fin', [(x - 1.1, r - 0.7), (x - 0.7, r), (x + 0.7, r), (x + 1.1, r - 0.7)], CHROME if k % 6 else CREAM, z=BORE, sides=64))
    return made


def element():
    made = [lathe('rod', [(116, 7.4), (161, 7.4)], CLAY, z=BORE, sides=32)]
    made += [lathe('washer', [(x, 13.4), (x + 0.6, 14.2), (x + 2.6, 14.2), (x + 3.2, 13.4)], CLAY, z=BORE, sides=44) for x in (118.6, 153)]
    for k in range(4):
        turn = math.pi / 4 + k * math.pi / 2
        made.append(lathe('stay', [(117, 1.5), (160, 1.5)], CHROME, y=16.4 * math.cos(turn), z=BORE + 16.4 * math.sin(turn), sides=14))
    made.append(lathe('ring', [(115.4, 16), (116, 18.4), (118.6, 18.4), (119.2, 16)], CHROME, z=BORE, sides=56))
    return made


def dish():
    outer = [(DISH - 4, 12), (DISH - 3.4, 18.4), (DISH, 19), (DISH + 3, 22), (DISH + 8, 27.2), (DISH + 16, 32.4), (DISH + 26, 36), (DISH + 36, 38), (RIM, 38.6)]
    inner = [(RIM, 37), (DISH + 36, 36.4), (DISH + 26, 34.4), (DISH + 16, 30.6), (DISH + 8, 25), (DISH + 4, 19), (DISH + 1, 10)]
    bowl = lathe('bowl', outer + inner, COPPER, z=BORE, sides=88)
    lip = hoop('lip', [(RIM - 3, 38.2), (RIM - 2.4, 40), (RIM, 40.7), (RIM + 2, 40), (RIM + 2.4, 38.6), (RIM + 1.4, 37), (RIM - 1, 36.6), (RIM - 3, 37)], CHROME)
    cone = lathe('cone', [(DISH, 11), (DISH + 4, 11), (DISH + 6, 9), (DISH + 30, 5.4), (DISH + 33, 4), (DISH + 34, 1)], CLAY, z=BORE, sides=40)
    made = [bowl, lip, cone]
    for k in range(-4, 5):
        y = k * 8.4
        tall = math.sqrt(38.6 ** 2 - y * y)
        made.append(lathe('bar', [(BORE - tall, 0.95), (BORE + tall, 0.95)], CHROME, y=y, axis='Z', at=RIM + 1.6, sides=10))
    return made


def frame():
    body = slab('frame', [(-50, 38), (-54, 30, 3), (-66, 23, 3), (-55, 12, 5), (-44, 0, 8), (-47, -26, 8), (-58, -60, 10), (-65, -92, 3), (-18, -99, 3), (-3, -46, 8), (14, 1, 6), (22, 8, 3), (74, 8, 4), (84, 18, 4), (84, 38)], -12, 12, BROWN, 2.4, 3, 6)
    cut(body, slab('window', [(29, 22), (29, 2), (52, 2), (52, 22)], -5.2, 5.2, INSIDE, 0))
    bow = strap('bow', [(10, 7), (12, -5, 9), (26, -19.4, 11), (58, -19.4, 9), (75, -8, 6), (78, 12)], 12, 3, CHROME, bevel=1.1, curve=8)
    keel = run('keel', [(-10, 22, 3), (10, 22, 3), (12, 40), (-12, 40)], 80, 122, BROWN, 1.4, 3, 5)
    pins = [lathe('pin', [(-13, 2), (-12.6, 3.1), (12.6, 3.1), (13, 2)], CHROME, z=z, axis='Y', at=x, sides=20) for x, z in ((60, 24), (16, 18), (-36, 20))]
    return [body, bow, keel, *pins]


def socket():
    collar = lathe('collar', [(16, 17.6), (17, 18.8), (24, 18.8), (26, 17), (34, 15)], CLAY, axis='Z', at=CELL, sides=52)
    trim = lathe('trim', [(14.6, 17.4), (15, 18.4), (17, 18.4), (17.4, 17)], CHROME, axis='Z', at=CELL, sides=52)
    for item in (collar, trim):
        cut(item, lathe('hole', [(8, 14.4), (30, 14.4)], INSIDE, axis='Z', at=CELL, sides=40))
    return [collar, trim]


def grips():
    rows = [(4, -14, 12, 24, 3), (-16, -17, 16.4, 24, 3), (-40, -24, 17.4, 24, 3), (-66, -31.6, 17, 24, 3), (-90, -39, 17.6, 25, 3), (-97, -41, 16, 24, 3)]
    hold = loft('hold', rows, SMOOTH, 40, 5, across='Z', bevel=1.2)
    made = [hold]
    for way in (-1, 1):
        face = slab('face', [(-31, -14, 5), (-36, -36, 6), (-51, -84, 4), (-28, -88, 4), (-16, -50, 6), (-6, -18, 5)], *sorted((way * 14.6, way * 17.8)), BAKELITE, 1.4, 3, 6)
        made += [face, slotted(-26, -50, way, 17.4, 3.6, BRASS, INSIDE, 1.2, 0.6 * way)]
    cap = loft('butt', [(-95, -40.5, 17.4, 25.4, 3), (-98, -41.6, 18, 26, 3), (-101.4, -42.6, 17, 25, 3)], CHROME, 40, 4, across='Z', bevel=0.9)
    return [*made, cap]


def cord():
    path = [(-46, 0, -102), (-48, -1, -110), (-55, -2, -117), (-66, -2, -118), (-78, 0, -110), (-85, 2, -96), (-87, 3, -76), (-85, 3, -54), (-82, 2, -34), (-82, 0, -14), (-84, -1, 6), (-82, -1, 20), (-74, 0, 27), (-62, 0, 28)]
    dense = []
    for i in range(len(path) - 1):
        a, b, c, d = (Vector(path[max(0, min(len(path) - 1, i + k))]) for k in (-1, 0, 1, 2))
        for k in range(6):
            t = k / 6
            dense.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) / 2)
    dense.append(Vector(path[-1]))
    made = [sweep('cord', dense, 2.7, CLOTH, 14)]
    made.append(lathe('plug', [(-108, 3.8), (-107, 5), (-101, 5.4), (-98, 5.4)], SMOOTH, axis='Z', at=-46, sides=24))
    made.append(lathe('plug', [(-68, 3.6), (-67, 4.8), (-60, 5.2), (-54, 5.2)], SMOOTH, z=28, sides=24))
    return made


def sights():
    rear = slab('fin', [(-44, 82), (-8, 85), (-22, 96, 5), (-32, 101, 2), (-39, 101, 2), (-46, 90, 8)], -3.4, 3.4, CHROME, 1.2, 3, 7)
    ears = slab('ears', [(-39.4, 97, 1), (-32, 97, 1), (-33, 109.6, 1), (-39.4, 109.6, 1)], -8, 8, DARK, 0.7, 2)
    cut(ears, block('notch', (-60, -20), (-2.2, 2.2), (103.6, 120), INSIDE, 0))
    stalk = slab('stalk', [(182, 95), (197, 97), (193, 106, 1.6), (189, 106, 1.6)], -1.4, 1.4, CHROME, 0.5, 2, 5)
    bead = lathe('bead', [(188.6, 0.6), (189, 1.7), (190.6, 2.3), (192.2, 1.9), (193, 0.6)], CLAY, z=106.4, sides=20)
    return [rear, ears, stalk, bead]


def tail():
    cap = lathe('tail', [(-88, 3), (-87.4, 7.6), (-85, 10), (-81, 10.6), (-79.4, 9), (-76, 8.6), (-74.6, 10), (-73.6, 17.4), (-71.6, 19), (-63.6, 19.4), (-62, 18.2), (-60, 15.2), (-52, 14.6)], CHROME, z=BORE, sides=64)
    for k in range(28):
        turn = k / 28 * math.tau
        cut(cap, lathe('flute', [(-74.6, 1.05), (-62.6, 1.05)], CHROME, y=19.7 * math.cos(turn), z=BORE + 19.7 * math.sin(turn), sides=8))
    return [cap, lathe('eye', [(-89, 1), (-88.8, 2.6), (-86, 3.2)], SMOOTH, z=BORE, sides=24)]


def trigger():
    return [slab('trigger', [(33.7, 17, 1), (42, 17, 1), (43.6, 8, 6), (42.2, -2, 6), (47.1, -12.6, 1.4), (44, -14.3, 1), (37.4, -4, 8), (36.6, 6, 6)], -4.4, 4.4, CHROME, 1.3, 3)]


def cell():
    core = lathe('core', [(-30, 7.4), (32, 7.4)], CLAY, axis='Z', at=CELL, sides=30)
    top = lathe('top', [(8, 9), (9, 13.6), (28, 13.6), (30, 11), (33, 6)], COPPER, axis='Z', at=CELL, sides=44)
    foot = lathe('foot', [(-46, 6), (-45, 9.6), (-42.6, 11), (-39.6, 11), (-38.4, 13.4), (-36, 14.2), (-28, 14.2), (-26.4, 12.6), (-25.4, 9)], COPPER, axis='Z', at=CELL, sides=48)
    stays = [lathe('stay', [(-28, 1.2), (12, 1.2)], CHROME, y=12.2 * math.sin(turn), axis='Z', at=CELL + 12.2 * math.cos(turn), sides=12) for turn in (math.pi / 4 + k * math.pi / 2 for k in range(4))]
    return [core, top, foot, *stays]


made = {
    'body': [*shell(), *dial(), *fins(), *element(), *dish(), *frame(), *socket(), *grips(), *cord(), *sights()], 'action': tail(), 'trigger': trigger(), 'mag': cell(),
    'rounds': [coil('charge', -25, 8, 9.2, 9.2, 7, 1.15, axis='Z', at=CELL)],
    'glow': [coil('wire', 122, 153, 9.2, 9.2, 8, 1.2), coil('spiral', DISH + 6, DISH + 31, 10.4, 6.6, 6, 1.25)],
}
marks = {'leftGrip': (12 * MM, 12 * MM, -40 * MM), 'muzzle': ((RIM + 3) * MM, 0, BORE * MM), 'ejection': (0, -28 * MM, 74 * MM), 'sights': (-37 * MM, 0, 106.4 * MM), 'pull': (-68 * MM, 0, 80 * MM), 'rightGrip': (-40.9 * MM, -32.7 * MM, -28 * MM), 'finger': (49.9 * MM, -1 * MM, 2.9 * MM), 'magazine': (CELL * MM, 0, -36 * MM)}
notes = {'style': 'slide', 'long': False, 'low': True, 'stroke': 15 * MM, 'pull': 'over'}
facts = {'butt': 88}
work('heater', made, paints, marks, notes, {'trigger': (38 * MM, 0, 18 * MM)}, {'mag': 0.9, 'rounds': 0.35, 'glow': 0.35, 'body': 1}, {'trigger': ('body',), 'body': ('trigger', 'action'), 'action': (), 'mag': ()}, facts)
