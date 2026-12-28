import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from shapes import MM, block, bridge, cut, eased, lathe, loft, place, rivet, run, slab, strap
from smithy import work

BORE = 43
MUZZLE = 716

pack.clear()
left = etched('left', [('1969 г.', 176, 27, 5.4), ('РК 7306', 176, 19.5, 5.4), ('7,62', 10, 26, 4.2)], (-70, 8), (200, 50), 1)
frame = steel('frame', (0.108, 0.108, 0.108), rough=0.36, wear=1.1, marks=(left,))
dark = steel('dark', (0.08, 0.08, 0.081), rough=0.34, wear=1.0)
tube = steel('tube', (0.112, 0.112, 0.112), rough=0.32, wear=0.9, soft=0.3)
bright = steel('bright', (0.3, 0.295, 0.285), bare=(0.5, 0.49, 0.47), rough=0.27, wear=0.8, warm=(0.17, 0.15, 0.13))
tin = steel('tin', (0.092, 0.092, 0.094), rough=0.4, wear=1.4, warm=(0.14, 0.13, 0.12), grime=0.9)
wood = laminate('wood', (0.17, 0.052, 0.024), (0.066, 0.017, 0.01))
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [frame, dark, tube, bright, tin, wood, brass, copper]
FRAME, DARK, TUBE, BRIGHT, TIN, WOOD, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    shell = slab('shell', [(-68, 48.5), (-68, 17, 5), (-61, 10, 6), (194, 10, 2), (194, 48.5)], -15.6, 15.6, FRAME, 1.3, 2)
    cut(shell, block('well', (90, 153), (-13.6, 13.6), (0, 60), DARK, 0))
    cut(shell, block('trough', (-52, 160), (-13.4, 13.4), (15, 60), DARK, 0))
    for way in (-1, 1):
        cut(shell, slab('dimple', [(108, 15.5, 3.5), (131, 15.5, 3.5), (131, 25, 3.5), (108, 25, 3.5)], way * 14.7, way * 17, FRAME, 0))
    rails = [block('rail', (-64, 150), (way * 13.2, way * 16.3), (46.6, 49.2), FRAME, 0.5) for way in (-1, 1)]
    trunnion = [run('trunnion', [(-14.6, 36), (-14.6, 50), (-11.5, 57, 3), (11.5, 57, 3), (14.6, 50), (14.6, 36)], 152, 196, FRAME, 0.8)]
    cut(trunnion[0], lathe('breech', [(140, 11), (170, 11)], DARK, z=BORE + 4, sides=20))
    rear = [block('rear', (-67, -50), (-13.6, 13.6), (30, 55), FRAME, 1.2)]
    rivets = [rivet('rivet', x, z, way, 15.6, r, FRAME, 1.1) for way in (-1, 1) for x, z, r in ((-58, 40, 3.1), (-58, 22, 3.1), (162, 40, 3), (162, 18, 3), (186, 41, 3), (186, 16, 3), (78, 15, 2.4))]
    pins = [lathe('pin', [(-16.6, 1.8), (-16.3, 2.6), (16.3, 2.6), (16.6, 1.8)], DARK, z=z, axis='Y', at=x, sides=16) for x, z in ((36, 23), (60, 27), (6, 26))]
    under = [lathe('stud', [(8.6, 3), (9.4, 3), (10.4, 3)], FRAME, y=y, axis='Z', at=x, sides=12) for x in (16, 80) for y in (-5, 5)]
    return [shell, *rails, *trunnion, *rear, *rivets, *pins, *under]


def arch(grow, x):
    line = [(15.0 + grow, 47.5), (15.0 + grow, 56)]
    line += [(math.cos(math.radians(a)) * (15.0 + grow), 57 + math.sin(math.radians(a)) * (15.4 + grow)) for a in range(8, 90, 9)]
    line = line + [(0, 72.4 + grow)] + [(-y, z) for y, z in line[::-1]]
    return [(x, y, z) for y, z in line]


def cover():
    spots, rings = [], []
    x = -66.0
    ribs = [-34 + i * 16.5 for i in range(10)]
    marks = sorted({-67, -65.6, -62, 149.0, 151.0, *[round(rib + off, 2) for rib in ribs for off in (-4.4, -3, -1.6, 1.6, 3, 4.4)]})
    for x in marks:
        lift = max([0, *[1 if abs(x - rib) <= 1.7 else 0.55 if abs(x - rib) <= 3.1 else 0 for rib in ribs]])
        grow = lift * 1.0 - (1.4 if x <= -66.9 else 0.5 if x <= -65 else 0)
        rings.append((x, grow, lift))
    mesh = bmesh.new()
    shaped = []
    for x, grow, lift in rings:
        ring = arch(grow if lift == 0 else 0, x)
        if lift:
            ring = [(px, py * (1 + lift * (0.066 if pz > 57.5 else 0)), pz + (lift * 1.0 * max(0, (pz - 57.5) / 15))) for px, py, pz in ring]
        shaped.append(ring)
    bridge(mesh, shaped)
    lid = place('cover', mesh, FRAME)
    mesh = bmesh.new()
    bridge(mesh, [arch(-1.3, -61), arch(-1.3, 160)])
    hollow = place('hollow', mesh, DARK)
    for vert in hollow.data.vertices:
        if vert.co.z < 48 * MM:
            vert.co.z = 40 * MM
    cut(lid, hollow)
    cut(lid, slab('port', [(44, 40), (44, 57.5, 3), (72, 57.5, 3), (80, 64.5, 4), (160, 64.5), (160, 40)], -24, -6, DARK, 0))
    button = [run('button', [(-5, 53, 1), (5, 53, 1), (5, 63, 2), (-5, 63, 2)], -70.5, -64, DARK, 0.6)]
    button += [block('groove', (-70.9, -70.2), (-4.2, 4.2), (z, z + 0.9), DARK, 0.2) for z in (55, 57.3, 59.6)]
    return [lid, *button]


def stock():
    rows = [(-66, 28, 14.8, 18.5, 5), (-84, 27, 15, 18.4, 3.8), (-112, 24, 15.4, 18, 3), (-150, 18, 16.4, 20, 2.8), (-190, 4, 18.4, 32, 2.7), (-226, -14, 20, 48, 2.8), (-262, -24, 20.6, 56, 3), (-303, -27, 20.4, 57, 3.1)]
    body = loft('stock', rows, WOOD, 40, 5)
    plate = loft('plate', [(-302.6, -27.2, 20.7, 57.4, 3.1), (-306, -27.4, 20.6, 57.4, 3.1), (-308, -27.8, 19, 55.6, 3.1)], DARK, 40, 1)
    tang = slab('tang', [(-106, 40), (-60, 44), (-60, 48.6), (-106, 44, 1)], -7.5, 7.5, DARK, 0.6)
    ring = strap('ring', [(-268, -76), (-268, -94, 6), (-246, -90, 6), (-246, -70)], 3.6, 3, DARK, bevel=0.8)
    screws = [lathe('screw', [(-307, 4), (-308.4, 4), (-308.9, 3)], BRIGHT, z=z, sides=18) for z in (12, -66)]
    return [body, plate, tang, ring, *screws]


def grip():
    rows = []
    for z, x, deep, wide, power in ((11, -5, 21, 12.6, 3.6), (3, -7, 20, 13, 3.1), (-8, -11, 18.6, 14, 2.8), (-22, -16, 18.6, 15.4, 2.6), (-40, -22.5, 20, 16.2, 2.6), (-56, -28, 20.6, 15.8, 2.6), (-70, -32.5, 21.6, 16.2, 2.8), (-79, -35.5, 22, 16.2, 3), (-81.6, -36.4, 20.4, 14.8, 3)):
        rows.append((z, x, wide, deep, power))
    body = loft('grip', rows, WOOD, 32, 4, across='Z')
    bolt = lathe('bolt', [(-82.2, 4), (-79, 4)], DARK, axis='Z', at=-36, sides=16)
    return [body, bolt]


def guard():
    bow = strap('guard', [(4, 9.2), (17, 9.2, 2), (20, -16, 9), (34, -22.5, 9), (66, -22.5, 9), (74, -12, 5), (75.5, 9.2)], 17, 1.7, FRAME, bevel=0.5, curve=7)
    foot = block('foot', (4, 30), (-8.5, 8.5), (8.2, 10.4), FRAME, 0.4)
    front = block('front', (70, 90), (-9.5, 9.5), (6.5, 10.4), FRAME, 0.6)
    catch = slab('catch', [(80.5, 10), (88.5, 10), (88.5, 1, 2), (85, -14, 2), (81, -19, 2), (79.4, -18, 1), (82, -4, 3)], -5.5, 5.5, DARK, 0.7)
    lines = [block('line', (80.3 + i * 0.7, 82.6 + i * 0.7), (-5.7, 5.7), (-16 + i * 3, -15 + i * 3), DARK, 0.2) for i in range(3)]
    return [bow, foot, front, catch, *lines]


def selector():
    arm = slab('arm', [(-9, 32, 6), (-8, 23, 5), (4, 21, 6), (14, 27, 6), (70, 38.6, 3), (100, 41, 1), (100, 47.6, 1), (40, 47.6, 3), (0, 42, 8)], -18.0, -16.7, FRAME, 0.45)
    rib = slab('armrib', [(8, 33, 2), (92, 43, 1), (92, 45, 1), (8, 37, 2)], -18.7, -17.6, FRAME, 0.45)
    hub = lathe('hub', [(-19.6, 4), (-19, 5.4), (-15, 5.4)], FRAME, z=30.5, axis='Y', at=0, sides=22)
    tab = slab('tab', [(91, 38.4, 1), (100, 39.4, 1), (100, 45, 1), (91, 45, 1)], -23, -17, FRAME, 0.7)
    return [arm, rib, hub, tab]


def barrel():
    pipe = lathe('barrel', [(150, 13), (198, 13), (199, 12), (400, 11), (640, 10.2), (690, 10), (691, 8.6)], TUBE, z=BORE, sides=36)
    nut = lathe('nut', [(688, 9.4), (689, 11), (700, 11), (701, 10.2), (704, 10.2), (705, 11), (MUZZLE - 2, 11), (MUZZLE, 9.6)], DARK, z=BORE, sides=36)
    cut(nut, lathe('bore', [(690, 4), (MUZZLE - 2, 4.4), (MUZZLE + 1, 7)], DARK, z=BORE, sides=24))
    gas = lathe('gas', [(198, 9), (204, 9), (205, 8), (352, 8), (354, 9.3), (366, 9.3), (367, 8.2), (396, 8.2), (397, 9.4), (402, 9.4)], TUBE, z=66, sides=28)
    chest = slab('gasblock', [(402, 30, 2), (430, 30, 2), (430, 54, 3), (420, 75.5, 4), (400, 75.5, 1), (400, 56, 3)], -11, 11, DARK, 1.8, 2)
    plug = lathe('plug', [(398, 10), (399, 10.8), (416, 10.8), (423, 8)], DARK, z=66, sides=28)
    rear = slab('rearblock', [(151, 50), (206, 50), (206, 74, 2), (199, 77.5, 3), (190, 75.5), (160, 73.5), (151, 73.5, 2)], -13.2, 13.2, DARK, 1.6, 2)
    leaf = slab('leaf', [(141, 79.4), (141, 82.6), (200, 80.4), (200, 77)], -5.6, 5.6, TUBE, 0.4)
    slide = slab('slider', [(158, 77.6), (171, 77.6), (171, 83.6, 1), (158, 84.2, 1)], -9.8, 9.8, DARK, 0.9, 2)
    notch = run('notch', [(-9, 79.4), (9, 79.4), (9, 91, 1), (1.15, 91), (1.15, 88), (-1.15, 88), (-1.15, 91), (-9, 91, 1)], 140, 144, DARK, 0.3)
    drum = lathe('windage', [(9, 4), (10, 5), (14, 5), (15, 4)], DARK, z=84, axis='Y', at=142, sides=20)
    foot = lathe('footsleeve', [(646, 11.4), (647, 12.6), (684, 12.6), (685, 11.4)], DARK, z=BORE, sides=32)
    tower = slab('tower', [(652, 50), (682, 50), (678, 62, 4), (675, 77), (658, 77), (655, 62, 4)], -5.6, 5.6, DARK, 1.2, 2)
    ears = run('ears', [(-9.6, 76, 1), (-10.2, 88, 5), (-6.5, 98.5, 2), (-3.4, 98.5, 0.6), (-5.8, 92, 2), (-6.6, 86, 4), (-3.6, 79.4, 2), (3.6, 79.4, 2), (6.6, 86, 4), (5.8, 92, 2), (3.4, 98.5, 0.6), (6.5, 98.5, 2), (10.2, 88, 5), (9.6, 76, 1)], 659, 675, DARK, 0.6)
    post = lathe('post', [(75, 2.6), (81, 2.6), (81.2, 1.05), (91, 1.05)], DARK, axis='Z', at=667, sides=14)
    return [pipe, nut, gas, chest, plug, rear, leaf, slide, notch, drum, foot, tower, ears, post]


def bipod():
    collar = lathe('collar', [(612, 12), (613, 14), (636, 14), (637, 12)], DARK, z=BORE, sides=36)
    yoke = slab('yoke', [(612, 20, 4), (636, 20, 4), (636, 40, 2), (612, 40, 2)], -15, 15, DARK, 2.4, 3)
    made = [collar, yoke]
    for way in (-1, 1):
        made.append(lathe('hinge', [(way * 13, 5.6), (way * 14, 7), (way * 22, 7), (way * 23, 5.6)], DARK, z=27, axis='Y', at=624, sides=24))
        made.append(strap('leg', [(624, 27), (600, 24, 10), (412, 23)], 6.4, 9, TUBE, y=way * 18, bevel=1.4, curve=5))
        made.append(slab('foot', [(424, 30, 3), (424, 16, 3), (396, 12, 4), (390, 17, 3), (392, 27, 4)], *sorted((way * 12.6, way * 23)), DARK, 1.8, 2))
    made.append(strap('clip', [(456, 30), (456, 17), (462, 17), (462, 30)], 42, 2, DARK, bevel=0.4))
    return made


def handguard():
    low = loft('lower', [(196, 32, 18, 20, 4), (206, 30.5, 21, 22.6, 3.4), (240, 29, 24.4, 24.6, 2.9), (290, 29.6, 24.6, 24, 2.9), (336, 32, 21, 21, 3.2), (353, 33.4, 18.4, 18.8, 3.6)], WOOD, 40, 4)
    top = loft('upper', [(209, 64, 14.6, 14.8, 2.5), (214, 64, 15.8, 15.8, 2.5), (280, 64, 16.4, 16.2, 2.5), (344, 64, 15.4, 15.2, 2.5), (350, 64, 14.4, 14.2, 2.5)], WOOD, 32, 3)
    cut(top, block('floor', (150, 400), (-40, 40), (20, 54.4), WOOD, 0))
    cut(low, block('roof', (150, 400), (-40, 40), (52.6, 80), WOOD, 0))
    for item in (top, low):
        eased(item, 0.7, 1, 50)
    cap = loft('cap', [(352, 34, 19, 19.4, 3.6), (364, 34.4, 18.8, 19, 3.6), (365.4, 34.4, 17, 17.2, 3.6)], DARK, 36, 1)
    collars = [lathe('collar', [(204, 15), (205, 16), (209.5, 16), (210.5, 15)], DARK, z=64.6, sides=26), lathe('collar', [(348.5, 14.6), (349.5, 15.6), (355, 15.4), (356, 14)], DARK, z=64.4, sides=26)]
    return [low, top, cap, *collars]


def carrier():
    body = run('carrier', [(-10.6, 48, 2), (-10.6, 58, 3), (-7, 64.5, 4), (7, 64.5, 4), (10.6, 58, 3), (10.6, 48, 2)], 34, 146, BRIGHT, 1, 2)
    cut(body, slab('cam', [(100, 40), (160, 40), (160, 53, 1), (108, 53, 3)], -20, 2, DARK, 0))
    bolt = lathe('boltbody', [(96, 6.6), (140, 6.6), (141, 8), (151, 8)], BRIGHT, y=-1, z=50, sides=22)
    stem = lathe('stem', [(-10, 5.6), (-20, 5.2), (-30, 4.6), (-36, 5.2), (-41, 5.2), (-43, 3.6)], BRIGHT, z=57, axis='Y', at=126, sides=18, bevel=0)
    for vert in stem.data.vertices:
        far = max(0, -vert.co.y - 18 * MM)
        vert.co.x += far * 0.34 - (0 if far < 14 * MM else (far - 14 * MM) * 0.1)
        vert.co.z += far * 0.16
    root = slab('root', [(114, 51, 2), (138, 51, 2), (136, 63, 3), (118, 63, 3)], -15, -8, BRIGHT, 1.2, 2)
    return [body, bolt, stem, root]


def trigger():
    return [slab('blade', [(33, 24, 3), (40, 24, 3), (45, 12, 5), (44.6, -1, 8), (48.6, -12.6, 2), (46.4, -14, 1), (41.2, -4, 7), (40, 8, 6), (34, 16, 4)], -4, 4, DARK, 1.2, 2)]


def magazine():
    x, z = 133, -74
    drum = lathe('drum', [(-25, 56), (-24, 62), (-21, 64.6), (-19, 66), (-15, 66), (-14, 64.6), (14, 64.6), (15, 66), (19, 66), (21, 64.6), (24, 62), (25, 56)], TIN, axis='Y', at=x, z=z, sides=64, bevel=0.5)
    front = lathe('front', [(22, 58), (26.4, 58), (28, 56), (28, 47), (26, 45), (26, 25), (28, 23), (28, 13), (29.4, 11), (29.4, 0.5)], TIN, axis='Y', at=x, z=z, sides=52)
    back = lathe('back', [(-29, 0.5), (-29, 14), (-26.6, 16), (-26.6, 42), (-28, 44), (-28, 55), (-26, 57), (-22, 57)], TIN, axis='Y', at=x, z=z, sides=52)
    ribs = []
    for way in (-1, 1):
        for i in range(6):
            turn = math.tau * (i + 0.5) / 6
            c, s = math.cos(turn), math.sin(turn)
            line = [(x + c * a - s * b, z + s * a + c * b, 2) for a, b in ((24, -3), (46, -3), (46, 3), (24, 3))]
            ribs.append(slab('rib', line, *sorted((way * 24.6, way * 28)), TIN, 0.9, 2))
    key = slab('key', [(x - 4, z - 20, 3), (x + 4, z - 20, 3), (x + 4, z + 20, 3), (x - 4, z + 20, 3)], 28.6, 32, DARK, 1, 2)
    neck = slab('neck', [(94, 38), (92, 8, 3), (86, -20, 6), (92, -44), (164, -44), (160, -8, 6), (152, 12, 3), (151, 38)], -12.6, 12.6, TIN, 1.8, 3)
    cut(neck, block('mouth', (98, 147), (-9.2, 9.2), (30, 50), DARK, 0))
    lug = slab('lug', [(88, 12, 2), (94, 12), (94, -10), (84, -10, 3)], -5, 5, DARK, 0.8)
    return [drum, front, back, *ribs, key, neck, lug]


def cartridge(x, y, z):
    case = lathe('case', [(x - 28, 5.0), (x - 27.4, 5.6), (x - 26, 5.6), (x - 25.6, 4.6), (x - 24.6, 4.6), (x - 24, 5.6), (x + 2, 5.1), (x + 6, 4.3), (x + 10.6, 4.25)], BRASS, y=y, z=z, sides=18)
    tip = lathe('tip', [(x + 10, 3.95), (x + 14, 3.9), (x + 19, 3.2), (x + 24, 1.9), (x + 27, 0.6)], COPPER, y=y, z=z, sides=16)
    return [case, tip]


made = {'body': [*receiver(), *cover(), *stock(), *grip(), *guard(), *selector(), *barrel(), *bipod(), *handguard()], 'action': carrier(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*cartridge(122, -4, 38.5), *cartridge(122, 3.6, 34)]}
marks = {
    'finger': (54 * MM, 0, -4 * MM), 'rightGrip': (-5 * MM, 0, -15 * MM), 'magazine': (123 * MM, 0, 10 * MM), 'leftGrip': (274 * MM, 0, 4 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (112 * MM, -16 * MM, 57 * MM), 'sights': (142 * MM, 0, 91 * MM), 'pull': (130 * MM, -58 * MM, 55 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 72 * MM, 'pull': 'R'}
work('rpk', made, paints, marks, notes, {'trigger': (36 * MM, 0, 23 * MM)}, {'action': 0.8, 'rounds': 0.6}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)})
