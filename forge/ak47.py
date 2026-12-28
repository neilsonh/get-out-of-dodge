import math
import sys
from pathlib import Path

import bmesh
import bpy

sys.path.insert(0, str(Path(__file__).parent))
import bake
import pack
from paint import etched, laminate, plain, steel
from shapes import MM, apply, block, bridge, cut, eased, join, lathe, loft, oval, place, polish, rivet, rounded, run, slab, strap

args = sys.argv[sys.argv.index('--') + 1:]
out = Path(args[0])
draft = args[1:] == ['draft']

SIDE = 2048
BORE = 43
BUTT, MUZZLE = -308, 562

pack.clear()
left = etched('left', [('1958 г.', 176, 27, 5.4), ('АЕ 4176', 176, 19.5, 5.4), ('7,62', 10, 26, 4.2)], (-70, 8), (200, 50), 1)
right = etched('right', [('АВ', 88, 34.5, 4.6), ('ОД', 88, 22, 4.6), ('4176', 178, 24, 4.4)], (-70, 8), (200, 50), -1)
frame = steel('frame', (0.122, 0.119, 0.113), rough=0.36, wear=1.0, marks=(left, right))
dark = steel('dark', (0.094, 0.092, 0.088), rough=0.34, wear=0.9)
tube = steel('tube', (0.13, 0.128, 0.123), rough=0.3, wear=0.8, soft=0.3)
bright = steel('bright', (0.3, 0.295, 0.285), bare=(0.5, 0.49, 0.47), rough=0.27, wear=0.8, warm=(0.17, 0.15, 0.13))
tin = steel('tin', (0.14, 0.137, 0.13), rough=0.38, wear=1.15, warm=(0.17, 0.155, 0.14), grime=0.9)
wood = laminate('wood')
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
    body = loft('stock', [(x, (top + low) / 2, wide, (top - low) / 2, power) for x, top, low, wide, power in ((-66, 46.5, 9.5, 14.8, 5), (-84, 45.4, 8.5, 15, 3.8), (-108, 43.6, 6, 15.8, 3), (-140, 41, -1, 17, 2.8), (-180, 38, -16, 18.4, 2.7), (-230, 34.2, -42, 19.6, 2.8), (-280, 30.4, -72, 20.2, 3), (-303, 28.6, -83, 20.2, 3.1))], WOOD, 36, 5)
    plate = loft('plate', [(-302.6, -27.2, 20.5, 56.4, 3.1), (-306, -27.4, 20.4, 56.4, 3.1), (-308, -27.8, 18.8, 54.6, 3.1)], DARK, 36, 1)
    trap = lathe('trap', [(-307, 9.4), (-308.3, 9.4), (-308.9, 8.4)], DARK, z=-24, sides=28)
    screws = [lathe('screw', [(-307, 4), (-308.4, 4), (-308.9, 3)], BRIGHT, z=z, sides=18) for z in (14, -66)]
    tang = slab('tang', [(-106, 42), (-60, 44), (-60, 48.6), (-106, 45, 1)], -7.5, 7.5, DARK, 0.6)
    heads = [lathe('head', [(44, 4), (z, 4), (z + 0.6, 3)], BRIGHT, axis='Z', at=x, sides=18) for x, z in ((-76, 47.5), (-96, 45.9))]
    base = slab('sling', [(-238, -46, 2), (-206, -36, 2), (-206, -32), (-238, -42)], -7, 7, DARK, 0.6)
    ring = strap('ring', [(-230, -44), (-230, -58, 6), (-212, -53, 6), (-212, -38)], 3.2, 3, DARK, bevel=0.8)
    return [body, plate, trap, *screws, tang, *heads, base, ring]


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


def barrel():
    steps = [(150, 13), (198, 13), (199, 9.4), (300, 8.6), (396, 8), (497, 7.4), (539, 7.2), (540, 7)]
    pipe = lathe('barrel', steps, TUBE, z=BORE, sides=28)
    nut = lathe('nut', [(536, 8.4), (537, 9.6), (546, 9.6), (547, 9.1), (549, 9.1), (550, 9.6), (560.6, 9.6), (562, 8.4)], DARK, z=BORE, sides=28)
    cut(nut, lathe('bore', [(544, 4), (560.6, 4), (563, 5.6)], DARK, z=BORE, sides=20))
    gas = lathe('gas', [(198, 9), (204, 9), (205, 8), (352, 8), (354, 9.3), (366, 9.3), (367, 8.2), (396, 8.2), (397, 9.4), (402, 9.4)], TUBE, z=66, sides=26)
    rod = lathe('rod', [(352, 2.6), (541, 2.6), (542, 3.6), (549, 3.6), (551, 2.4)], TUBE, z=27.5, sides=14)
    return [pipe, nut, gas, rod]


def blocks():
    sleeve = lathe('sleeve', [(400, 10), (401, 11), (431, 11), (432, 10)], DARK, z=BORE, sides=26)
    chest = slab('gasblock', [(402, 44), (430, 44), (430, 52, 3), (420, 75.5, 4), (400, 75.5, 1), (400, 56, 3)], -9, 9, DARK, 1.8, 2)
    plug = lathe('plug', [(398, 10), (399, 10.8), (416, 10.8), (423, 8)], DARK, z=66, sides=24)
    vents = [lathe('vent', [(-9.2, 1.7), (9.2, 1.7)], DARK, z=66, axis='Y', at=x, sides=10) for x in (374, 380, 386)]
    lug = slab('lug', [(404, 34), (428, 34), (428, 24, 2), (404, 24, 2)], -5, 5, DARK, 0.8)
    foot = lathe('footsleeve', [(499, 9.6), (500, 10.6), (533, 10.6), (534, 9.6)], DARK, z=BORE, sides=26)
    tower = slab('tower', [(503, 48), (531, 48), (529, 60, 4), (526, 77), (507, 77), (505, 60, 4)], -5.6, 5.6, DARK, 1.2, 2)
    drum = lathe('drum', [(-8.2, 4.6), (-7.6, 5.4), (7.6, 5.4), (8.2, 4.6)], DARK, z=73, axis='Y', at=516.5, sides=22)
    ears = run('ears', [(-9.6, 76, 1), (-10.2, 88, 5), (-6.5, 98.5, 2), (-3.4, 98.5, 0.6), (-5.8, 92, 2), (-6.6, 86, 4), (-3.6, 79.4, 2), (3.6, 79.4, 2), (6.6, 86, 4), (5.8, 92, 2), (3.4, 98.5, 0.6), (6.5, 98.5, 2), (10.2, 88, 5), (9.6, 76, 1)], 509, 524, DARK, 0.6)
    post = lathe('post', [(75, 2.6), (81, 2.6), (81.2, 1.05), (91, 1.05)], DARK, axis='Z', at=516.5, sides=14)
    under = slab('rodhole', [(505, 36), (529, 36), (527, 23.5, 3), (507, 23.5, 3)], -4.6, 4.6, DARK, 1)
    swivel = strap('swivel', [(410, 47), (410, 60, 5), (424, 60, 5), (424, 47)], 3, 2.8, DARK, y=11.6, bevel=0.8)
    rear = slab('rearblock', [(151, 50), (206, 50), (206, 74, 2), (199, 77.5, 3), (190, 75.5), (160, 73.5), (151, 73.5, 2)], -13.2, 13.2, DARK, 1.6, 2)
    under2 = lathe('rearsleeve', [(194, 13.4), (195, 14.4), (207, 14.4), (208, 13.6)], DARK, z=BORE + 1, sides=26)
    ears2 = [slab('wing', [(154, 71), (203, 71), (203, 79, 3), (196, 82.5, 4), (184, 79, 6), (170, 77.6, 4), (154, 76, 2)], way * 7, way * 12.4, DARK, 0.8) for way in (-1, 1)]
    leaf = slab('leaf', [(141, 79.4), (141, 82.6), (200, 80.4), (200, 77)], -5.6, 5.6, TUBE, 0.4)
    ticks = [block('tick', (150 + i * 4.4, 150.7 + i * 4.4), (-4.4, 4.4), (82.0 - i * 0.164, 82.42 - i * 0.164), DARK, 0) for i in range(9)]
    slide = slab('slider', [(158, 77.6), (171, 77.6), (171, 83.6, 1), (158, 84.2, 1)], -9.8, 9.8, DARK, 0.9, 2)
    notch = run('notch', [(-6.8, 79.4), (6.8, 79.4), (6.8, 91, 1), (1.15, 91), (1.15, 88), (-1.15, 88), (-1.15, 91), (-6.8, 91, 1)], 140, 144, DARK, 0.3)
    lever = slab('lever', [(184, 50), (196, 50), (198, 60, 5), (190, 64, 5), (183, 58, 4)], -15.4, -12.6, DARK, 0.7)
    return [sleeve, chest, plug, *vents, lug, foot, tower, drum, ears, post, under, swivel, rear, under2, *ears2, leaf, *ticks, slide, notch, lever]


def handguard():
    low = loft('lower', [(196, 33, 17.6, 18.6, 4), (206, 32.5, 19, 19.4, 3.4), (232, 31, 21.4, 21, 3), (258, 31, 22.4, 21.4, 2.9), (296, 32, 20.6, 20.4, 3), (336, 33.4, 18.2, 18.6, 3.4), (353, 34, 17.4, 17.8, 3.6)], WOOD, 36, 4)
    top = loft('upper', [(209, 64, 14.6, 14.8, 2.5), (214, 64, 15.8, 15.8, 2.5), (280, 64, 16.4, 16.2, 2.5), (344, 64, 15.4, 15.2, 2.5), (350, 64, 14.4, 14.2, 2.5)], WOOD, 32, 3)
    cut(top, block('floor', (150, 400), (-40, 40), (20, 54.4), WOOD, 0))
    cut(low, block('roof', (150, 400), (-40, 40), (52.6, 80), WOOD, 0))
    for item in (top, low):
        eased(item, 0.7, 1, 50)
    cap = loft('cap', [(352, 34, 18.3, 18.8, 3.6), (353, 34, 19, 19.4, 3.6), (364, 34.4, 18.4, 18.6, 3.6), (365.4, 34.4, 17, 17.2, 3.6)], DARK, 36, 1)
    collar = lathe('collar', [(204, 15), (205, 16), (209.5, 16), (210.5, 15)], DARK, z=64.6, sides=26)
    collar2 = lathe('collar2', [(348.5, 14.6), (349.5, 15.6), (355, 15.4), (356, 14)], DARK, z=64.4, sides=26)
    return [low, top, cap, collar, collar2]


def selector():
    arm = slab('arm', [(-9, 32, 6), (-8, 23, 5), (4, 21, 6), (14, 27, 6), (70, 38.6, 3), (100, 41, 1), (100, 47.6, 1), (40, 47.6, 3), (0, 42, 8)], -18.0, -16.7, FRAME, 0.45)
    rib = slab('armrib', [(8, 33, 2), (92, 43, 1), (92, 45, 1), (8, 37, 2)], -18.7, -17.6, FRAME, 0.45)
    hub = lathe('hub', [(-19.6, 4), (-19, 5.4), (-15, 5.4)], FRAME, z=30.5, axis='Y', at=0, sides=22)
    tab = slab('tab', [(91, 38.4, 1), (100, 39.4, 1), (100, 45, 1), (91, 45, 1)], -23, -17, FRAME, 0.7)
    return [arm, rib, hub, tab]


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


BEND, ARC = 330.0, 224.0


def bent(along, far):
    angle = along / BEND
    return 121.5 + BEND - (BEND - far) * math.cos(angle), 40 - (BEND - far) * math.sin(angle)


def magazine():
    ribs = (-0.56, -0.02, 0.5)
    mesh = bmesh.new()
    rings = []
    ways = [-1.0, -0.94, -0.84]
    for rib in ribs:
        ways += [rib - 0.145, rib - 0.095, rib + 0.095, rib + 0.145]
    ways += [0.84, 0.94, 1.0]
    steps = [0, 4, 16, 42, 47, 52, *[52 + 152 * i / 16 for i in range(1, 17)], 208, 213, 220]
    for along in steps:
        share = along / ARC
        deep = 31.2 - share * 1.2
        lift = 0 if along < 45 or along > 211 else 0.6 if along < 50 or along > 206 else 1
        ring = []
        for face in (1, -1):
            for way in ways if face == 1 else ways[::-1]:
                near = min(abs(way - rib) for rib in ribs)
                raised = lift * (2.3 if near < 0.1 else 0)
                wide = 12.5 + raised - (2.6 if abs(way) > 0.99 else 0.7 if abs(way) > 0.9 else 0)
                x, z = bent(along, way * deep)
                ring.append((x, face * wide, z))
        rings.append(ring)
    bridge(mesh, rings)
    body = place('magbody', mesh, TIN)
    cut(body, slab('mouth', [(94, 60), (150, 60), (150, 32), (94, 32)], -9.6, 9.6, DARK, 0))

    def strip(name, ways, wide, start, end, thick):
        inner, outer = [], []
        for i in range(19):
            along = start + (end - start) * i / 18
            inner.append(bent(along, ways * (31 - along / ARC * 1.2)))
            outer.append(bent(along, ways * (31 - along / ARC * 1.2 + thick)))
        return slab(name, inner + outer[::-1], -wide, wide, TIN, 0.5)

    spine = strip('spine', -1, 5, 14, 218, 1.6)
    nose = strip('nose', 1, 6.4, 40, 218, 1.2)
    corners = [bent(219, -34.4), bent(219, 33.4), bent(225, 34.2), bent(225, -35)]
    floor = slab('floor', corners, -14.6, 14.6, TIN, 1, 2)
    boss = slab('boss', [bent(224, -14), bent(224, 14), bent(226.4, 12), bent(226.4, -12)], -8, 8, TIN, 0.7)
    front = slab('lugfront', [bent(0, 30), bent(17, 30), bent(17, 34.5), bent(6, 35.5)], -6, 6, TIN, 0.7)
    back = slab('lugback', [bent(22, -30), bent(40, -30), bent(38, -36.5), bent(24, -36.5)], -5, 5, TIN, 0.8)
    follower = block('follower', (96, 148), (-9, 9), (28, 33), DARK, 1)
    return [body, spine, nose, floor, boss, front, back, follower]


def cartridge(x, y, z):
    case = lathe('case', [(x - 28, 5.0), (x - 27.4, 5.6), (x - 26, 5.6), (x - 25.6, 4.6), (x - 24.6, 4.6), (x - 24, 5.6), (x + 2, 5.1), (x + 6, 4.3), (x + 10.6, 4.25)], BRASS, y=y, z=z, sides=18)
    tip = lathe('tip', [(x + 10, 3.95), (x + 14, 3.9), (x + 19, 3.2), (x + 24, 1.9), (x + 27, 0.6)], COPPER, y=y, z=z, sides=16)
    return [case, tip]


def flat(item):
    held = item.modifiers.new('t', 'TRIANGULATE')
    held.quad_method = 'BEAUTY'
    with bpy.context.temp_override(object=item, active_object=item, selected_objects=[item]):
        bpy.ops.object.modifier_apply(modifier=held.name)


made = {
    'body': [*receiver(), *cover(), *stock(), *grip(), *guard(), *barrel(), *blocks(), *handguard()],
    'selector': selector(), 'action': carrier(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*cartridge(122, -4, 38.5), *cartridge(122, 3.6, 34)],
}
parts = {name: polish(join(name, items)) for name, items in made.items()}
for name, item in parts.items():
    item.data.calc_loop_triangles()
    print(name, len(item.data.loop_triangles), flush=True)
reach = [vert.co.x / MM for vert in parts['body'].data.vertices]
print('long', min(reach), max(reach))

if draft:
    for paint in paints:
        links = paint.links
        paint.show('normal')
        parting = paint.nodes.new('ShaderNodeSeparateColor')
        links.new(paint.ways['surface'], parting.inputs[0])
        paint.join(paint.ways['color'], paint.shader.inputs['Base Color'])
        links.new(parting.outputs[1], paint.shader.inputs['Roughness'])
        links.new(parting.outputs[2], paint.shader.inputs['Metallic'])
    bpy.ops.wm.save_as_mainfile(filepath=str(out))
    sys.exit()

items = list(parts.values())
bake.unwrap(items, {'action': 0.8, 'rounds': 0.7})
seen = {'selector': ('body',), 'trigger': ('body',), 'body': ('selector', 'trigger')}
images = bake.bake(items, paints, SIDE, seen, 40)
marks = {
    'finger': (54 * MM, 0, -4 * MM), 'rightGrip': (-5 * MM, 0, -15 * MM), 'magazine': (121 * MM, 0, 10 * MM), 'leftGrip': (250 * MM, 0, 10 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (112 * MM, -16 * MM, 57 * MM),
    'sights': (142 * MM, 0, 91 * MM), 'pull': (130 * MM, -58 * MM, 55 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 72 * MM, 'pull': 'R'}
pivots = {'trigger': (36 * MM, 0, 23 * MM), 'selector': (0, 0, 30.5 * MM)}
pack.ship(out, parts, pivots, marks, notes, pack.finish('ak47', images['color'], images['normal'], images['surface']))
