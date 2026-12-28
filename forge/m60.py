import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import rifle
from shapes import MM, block, bridge, cut, lathe, loft, place, rivet, run, slab, strap
from smithy import work

BORE, GAS = 56, 33
MUZZLE = 765
ROUND = 110

pack.clear()
left = etched('left', [('MACHINE GUN, 7.62-MM, M60', -28, 47, 5.4), ('NO. 184706', -28, 39.6, 5)], (-104, 24), (100, 72), 1)
label = etched('label', [('100 CARTRIDGES', 108, -22, 9.5), ('7.62 MM NATO', 108, -37, 9.5), ('BALL M80', 108, -52, 9.5)], (50, -80), (166, 10), 1)
shell = enamel('shell', (0.074, 0.079, 0.069), rough=0.47, wear=1.8, dust=0.8, marks=(left,))
dark = enamel('dark', (0.045, 0.047, 0.043), rough=0.4, wear=1.7, dust=0.4)
plastic = polymer('plastic', (0.034, 0.034, 0.033), rough=0.48, wear=1.8, dust=1.0)
rubber = polymer('rubber', (0.014, 0.0135, 0.0135), rough=0.72, grain=0.6, wear=0.5)
barrel_ = steel('barrel', (0.112, 0.113, 0.108), rough=0.34, wear=0.9, soft=0.4)
bright = steel('bright', (0.33, 0.325, 0.315), bare=(0.52, 0.51, 0.49), rough=0.28, wear=0.7, warm=(0.22, 0.2, 0.18))
olive = enamel('olive', (0.058, 0.064, 0.03), rough=0.52, wear=1.2, under=(0.3, 0.29, 0.27), marks=((*label, (0.62, 0.46, 0.08)),))
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, dark, plastic, rubber, barrel_, bright, olive, brass, copper]
SHELL, DARK, PLASTIC, RUBBER, BARREL, BRIGHT, OLIVE, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    tub = run('tub', [(-21, 24, 2), (21, 24, 2), (22, 40), (22, 72, 1), (-22, 72, 1), (-22, 40)], -106, 194, SHELL, 1, 2)
    cut(tub, slab('port', [(86, 32, 3), (166, 32, 3), (166, 54, 3), (86, 54, 3)], -34, -8, DARK, 0))
    made = [tub]
    for way in (-1, 1):
        low, high = sorted((way * 20, way * 24.4))
        made.append(slab('rail', [(-100, 58, 2), (80 if way < 0 else 60, 58, 2), (80 if way < 0 else 60, 67, 2), (-100, 67, 2)], low, high, SHELL, 0.9, 2))
        made.append(slab('rail', [(-100, 27, 2), (72, 27, 2), (72, 33, 2), (-100, 33, 2)], *sorted((way * 20, way * 23.4)), SHELL, 0.8, 2))
        made += [rivet('rivet', x, 62.5, way, 24.2, 2.6, SHELL, 0.9) for x in (-92, -60, -28, 4, 36)]
        made += [rivet('rivet', x, 30, way, 23.2, 2, SHELL, 0.7) for x in (-90, -8, 52)]
        made.append(slab('trunnion', [(172, 28, 3), (198, 28, 3), (198, 74, 4), (172, 74, 4)], *sorted((way * 18, way * 25)), SHELL, 1.4, 2))
        made += [rivet('bolt', 185, z, way, 24.8, 3.6, DARK, 1.2) for z in (36, 64)]
    made.append(slab('flap', [(84, 54, 1.4), (168, 54, 1.4), (168, 57.4, 1.4), (84, 57.4, 1.4)], -26.6, -20, DARK, 0.7, 2))
    made.append(slab('slot', [(66, 42, 1.6), (182, 42, 1.6), (182, 46, 1.6), (66, 46, 1.6)], -22.6, -21, DARK, 0.2))
    tray = slab('tray', [(62, 63, 2), (152, 63, 2), (152, 73, 2), (62, 73, 2)], 14, 42, SHELL, 1.2, 2)
    cut(tray, block('hollow', (66, 148), (10, 60), (68, 90), DARK, 0))
    hang = slab('hang', [(58, 10, 3), (158, 10, 3), (158, 62, 3), (58, 62, 3)], 21, 27, SHELL, 1.2, 2)
    cut(hang, *[slab('light', [(x, 20, 4), (x + 34, 20, 4), (x + 34, 50, 4), (x, 50, 4)], 24.8, 40, DARK, 0) for x in (68, 114)])
    return [*made, tray, hang]


def lower():
    house = slab('house', [(-64, 27), (-60, 12, 6), (-40, 7, 6), (30, 7), (74, 10, 4), (80, 27)], -15.6, 15.6, SHELL, 1.6, 2)
    grip = loft('grip', [(z, x, wide, deep, power) for z, x, wide, deep, power in ((10, -4, 14, 25, 4), (2, -5, 14.4, 24, 3.6), (-10, -9, 15, 21.6, 3), (-26, -14, 16, 21.4, 2.8), (-46, -20.4, 16.6, 22, 2.7), (-68, -27.4, 16.6, 22.6, 2.7), (-88, -33.4, 17, 24.6, 3), (-95, -35.6, 16.6, 24.6, 3), (-97, -36, 15, 23, 3))], PLASTIC, 36, 4, across='Z')
    for way in (-1, 1):
        cut(grip, *[slab('line', [(-52 - i * 1.9, -21 - i * 5), (6 - i * 1.9, -21 - i * 5), (6 - i * 1.9, -22.4 - i * 5), (-52 - i * 1.9, -22.4 - i * 5)], *sorted((way * 15.2, way * 26)), PLASTIC, 0) for i in range(13)])
    bow = strap('bow', [(20, 9), (24, -16, 10), (36, -25, 11), (66, -25, 12), (77, -10, 8), (79, 11)], 13, 2.6, SHELL, bevel=0.8, curve=7)
    hub = lathe('hub', [(15, 7), (17.4, 7), (18.6, 6), (18.8, 0.8)], DARK, z=18, axis='Y', at=-12, sides=24)
    arm = slab('arm', [(-16, 22, 3), (-8, 22, 3), (10, 17.6, 2.4), (10, 13, 2.4), (-14, 13.4, 3)], 17.6, 21, DARK, 1, 2)
    pins = [lathe('pin', [(-17, 2.6), (-16.4, 3.6), (16.4, 3.6), (17, 2.6)], BRIGHT, z=z, axis='Y', at=x, sides=18) for x, z in ((-50, 18), (66, 18))]
    return [house, grip, bow, hub, arm, *pins]


def stock():
    collar = run('collar', [(-20, 25, 4), (20, 25, 4), (22, 66, 5), (14, 73, 5), (-14, 73, 5), (-22, 66, 5)], -112, -102, DARK, 1.4, 2)
    body = loft('stock', [(x, z, wide, tall, power) for x, z, wide, tall, power in ((-110, 48, 20, 22, 4), (-114, 48, 21, 23.4, 3.8), (-134, 46, 21, 23.4, 3.6), (-176, 39, 20.6, 25.4, 3.4), (-226, 29, 20.8, 34, 3.4), (-276, 18.4, 21.4, 43.4, 3.5), (-312, 12.6, 22, 49, 3.6), (-318, 12.2, 21.4, 48.6, 3.6))], PLASTIC, 40, 5)
    for way in (-1, 1):
        cut(body, *[slab('groove', [(-152, 47 - i * 8, 2), (-300, 41 - i * 15, 2), (-300, 37.4 - i * 15, 2), (-152, 44 - i * 8, 2)], *sorted((way * 19.4, way * 30)), PLASTIC, 0) for i in range(3)])
    shoe = loft('shoe', [(-111, 48, 20.6, 22.6, 4), (-112, 48, 21.8, 24.2, 3.8), (-127, 46.6, 21.8, 24.2, 3.7), (-128, 46.5, 20.4, 22.8, 3.7)], SHELL, 40, 1)
    screws = [lathe('screw', [(-23, 3), (-22.4, 4), (22.4, 4), (23, 3)], BRIGHT, z=z, axis='Y', at=-119.6, sides=20) for z in (38, 56)]
    screws += [lathe('screw', [(66, 3.6), (71.4, 3.6), (72, 2.8)], BRIGHT, axis='Z', at=-119.6, y=y, sides=20) for y in (-9, 9)]
    cut(body, *[block('line', (x, x + 2), (-11, 11), (z, z + 14), DARK, 0) for x, z in ((-142 - i * 7, max(66.6 - i * 0.84, 62.9 - i * 0.18)) for i in range(15))])
    seam = slab('seam', [(-130, 66), (-250, 58), (-250, 63.4, 1), (-190, 65.4, 6), (-130, 71, 1)], -1.6, 1.6, PLASTIC, 0.5, 2)
    pad = loft('pad', [(-317.6, 12.2, 21.4, 48.6, 3.6), (-320, 12, 22, 49.6, 3.6), (-328, 11.6, 21.6, 49.2, 3.5), (-331, 11.4, 19, 46.6, 3.4)], RUBBER, 40, 1)
    cut(pad, *[block('line', (-336, -329.4), (-30, 30), (z, z + 2), RUBBER, 0) for z in range(-30, 58, 8)])
    rest = strap('rest', [(-322, 60), (-300, 66.4, 6), (-262, 62.6)], 25, 2.6, SHELL, bevel=0.8)
    swivel = strap('swivel', [(-252, -8), (-254, -24, 6), (-226, -18, 6), (-226, -2)], 5, 3.4, DARK, bevel=1)
    return [collar, body, shoe, *screws, seam, pad, rest, swivel]


def front():
    hand = loft('hand', [(x, z, wide, tall, power) for x, z, wide, tall, power in ((196, 33, 23, 24, 3.6), (199, 32.6, 25.6, 26.6, 3.6), (212, 32, 28, 28.4, 3.4), (250, 32, 28.6, 29, 3.3), (320, 32.6, 28, 28.4, 3.3), (362, 34, 26, 26, 3.4), (374, 35, 24, 24, 3.6), (377, 35.4, 21.6, 21.6, 3.6))], PLASTIC, 44, 4)
    cut(hand, lathe('channel', [(180, 17), (400, 17)], PLASTIC, z=BORE + 6, sides=30))
    for way in (-1, 1):
        cut(hand, *[slab('rib', [(222 + i * 17, 13, 3), (230 + i * 17, 13, 3), (230 + i * 17, 47, 3), (222 + i * 17, 47, 3)], *sorted((way * 26, way * 40)), PLASTIC, 0) for i in range(8)])
    pipe = lathe('barrel', [(190, 15), (214, 15), (216, 13.4), (380, 13), (440, 12), (560, 11.4), (640, 10.6), (690, 10.4), (691, 12.4), (698, 13), (704, 13), (706, 11.6), (712, 11.6), (714, 13), (758, 13), (763, 12), (MUZZLE, 10.6)], BARREL, z=BORE, sides=36)
    cut(pipe, lathe('bore', [(708, 6.4), (766, 6.4), (767, 9)], DARK, z=BORE, sides=24))
    for way in (-1, 1):
        cut(pipe, block('flash', (718, 754), sorted((way * 5, way * 20)), (BORE - 2.1, BORE + 2.1), DARK, 0), block('flash', (718, 754), (-2.1, 2.1), sorted((BORE + way * 5, BORE + way * 20)), DARK, 0))
    collars = [lathe('collar', [(x, 14.6), (x + 1, 15.8), (x + 13, 15.8), (x + 14, 14.6)], SHELL, z=BORE, sides=32) for x in (384, 636)]
    gas = lathe('gas', [(370, 9), (400, 9), (402, 12.4), (404, 13), (512, 13), (514, 12), (516, 9.4), (530, 9.4), (531, 11), (542, 11), (543.6, 9.6)], SHELL, z=GAS, sides=32)
    yoke = slab('yoke', [(492, 22, 3), (520, 22, 3), (518, 64, 6), (510, 71, 5), (500, 71, 5), (494, 64, 6)], -9, 9, SHELL, 2, 2)
    wire = strap('wire', [(536, 30), (556, 34, 5), (556, 46, 5), (520, 52)], 2, 2, BRIGHT, bevel=0.6)
    return [hand, pipe, *collars, gas, yoke, wire]


def bipod():
    hub = slab('hub', [(644, 34, 4), (672, 34, 4), (672, 46), (644, 46)], -21, 21, SHELL, 2, 2)
    ring = lathe('ring', [(646, 15), (648, 16.8), (668, 16.8), (670, 15)], SHELL, z=BORE, sides=32)
    made = [hub, ring]
    for way in (-1, 1):
        made.append(lathe('knuckle', [(way * 17 - 6, 7), (way * 17 - 5, 8), (way * 17 + 5, 8), (way * 17 + 6, 7)], DARK, z=32, axis='Y', at=657, sides=24))
        leg = slab('leg', [(656, 37, 3), (656, 27, 3), (430, 8, 3), (420, 8, 3), (420, 17, 3), (430, 18, 3)], *sorted((way * 15, way * 22)), SHELL, 1.8, 2)
        cut(leg, slab('trough', [(636, 32, 1.6), (636, 29.4, 1.6), (446, 12.6, 1.6), (446, 15.8, 1.6)], *sorted((way * 20.4, way * 30)), DARK, 0))
        made += [leg, slab('foot', [(424, 20, 3), (424, 6, 3), (398, -1, 3), (392, 2, 3), (394, 10, 3), (408, 15, 3)], *sorted((way * 12.6, way * 24.4)), DARK, 1.6, 2), rivet('stud', 520, 21.6, way, 21.8, 3, BRIGHT, 1.2)]
    return made


def sights():
    base = slab('base', [(-102, 71), (-70, 71), (-72, 80, 2), (-100, 80, 2)], -15, 15, DARK, 1.2, 2)
    walls = [slab('wall', [(-100, 78), (-74, 78), (-80, 100, 5), (-92, 100, 5)], *sorted((way * 12, way * 15)), DARK, 0.9, 2) for way in (-1, 1)]
    leaf = slab('leaf', [(-89, 78), (-85.6, 78), (-85.6, 118, 1), (-89, 118, 1)], -10.6, 10.6, DARK, 0.7, 2)
    cut(leaf, block('window', (-95, -80), (-7.4, 7.4), (87, 114.4), DARK, 0))
    slide = slab('slide', [(-90, 97.4), (-84.6, 97.4), (-84.6, 104.4, 1), (-90, 104.4, 1)], -11.6, 11.6, DARK, 0.6, 2)
    cut(slide, block('gap', (-95, -80), (-3.2, 3.2), (101, 110), DARK, 0))
    screw = lathe('screw', [(-19, 4), (-18.4, 5), (-14.6, 5), (-14, 4)], BRIGHT, z=88, axis='Y', at=-87, sides=22)
    foot = slab('foot', [(618, 66), (650, 66), (642, 78, 3), (626, 78, 3)], -7, 7, SHELL, 1.4, 2)
    blade = slab('blade', [(622, 76), (646, 76), (636, 104.4, 1), (631, 104.4, 1)], -1.5, 1.5, DARK, 0.3)
    ears = [slab('ear', [(622, 76), (646, 76), (641, 99, 4), (627, 99, 4)], *sorted((way * 7, way * 9.2)), SHELL, 0.7, 2) for way in (-1, 1)]
    return [base, *walls, leaf, slide, screw, foot, blade, *ears]


def carry():
    arms = [slab('arm', [(x, 48, 3), (x + 9, 48, 3), (x + 9, 98, 3), (x, 98, 3)], 22, 26.6, SHELL, 1.2, 2) for x in (206, 296)]
    bar = lathe('bar', [(200, 6), (202, 8), (208, 8.6), (256, 9.4), (304, 8.6), (310, 8), (312, 6)], PLASTIC, y=25, z=97, sides=28)
    ring = lathe('hold', [(200, 17), (202, 18.4), (218, 18.4), (220, 17)], SHELL, z=BORE + 3, sides=32)
    return [*arms, bar, ring]


def lid():
    mesh = bmesh.new()
    def shape(x, wide, tall, top):
        half = [(wide, 73), (wide, tall), (wide - 3, tall + 4), (top, tall + 9), (top - 3, tall + 10)]
        return [(x, y, z) for y, z in [(-y, z) for y, z in half[::-1]] + half]
    bridge(mesh, [shape(-68, 17, 74, 10), shape(-66, 18, 75, 11), shape(-20, 19, 80, 12), shape(40, 21.4, 85, 13), shape(150, 21.4, 85, 13), shape(166, 20, 80, 12), shape(170, 18, 76, 11)])
    cover = place('cover', mesh, SHELL)
    cut(cover, slab('tray', [(-52, 67), (152, 67), (152, 78, 2), (-52, 78, 2)], -14, 14, DARK, 0))
    arm = run('arm', [(-3.4, 74, 1), (3.4, 74, 1), (3.4, 77.6, 1), (-3.4, 77.6, 1)], -48, 118, BRIGHT, 0.8, 2)
    pawls = [slab('pawl', [(120, 74.4, 1), (146, 74.4, 1), (146, 77.6, 1), (120, 77.6, 1)], y - 3.4, y + 3.4, BRIGHT, 1, 2) for y in (-8, 0, 8)]
    pin = lathe('pin', [(-13, 1.8), (13, 1.8)], BRIGHT, z=75.6, axis='Y', at=-36, sides=14)
    ribs = [slab('rib', [(56, z, 1), (146, z, 1), (146, z + 4, 1), (56, z + 4, 1)], y - 2, y + 2, SHELL, 1.3, 2) for y, z in ((-7.6, 92.6), (0, 92.6), (7.6, 92.6))]
    panel = slab('panel', [(-50, 77.4, 2), (24, 83.6, 2), (24, 90, 2), (-50, 85.6, 2)], -9, 9, SHELL, 1.4, 2)
    def crown(x):
        return 85 + (x + 66) * 0.1087 if x < -20 else 90 + (x + 20) / 12
    ribs += [slab('bar', [(x, crown(x) - 3), (x + 5, crown(x + 5) - 3), (x + 5, crown(x + 5) + 1.6, 1), (x, crown(x) + 1.6, 1)], -7.4, 7.4, SHELL, 0.8, 2) for x in range(-50, 22, 12)]
    ribs += [slab('edge', [(-56, crown(-56) - 3), (-20, 87), (26, crown(26) - 3), (26, crown(26) + 1.5, 1), (-20, 91.5), (-56, crown(-56) + 1.5, 1)], *sorted((way * 7.6, way * 9.6)), SHELL, 0.7, 2) for way in (-1, 1)]
    ribs += [slab('hem', [(32, 88), (48, 88), (48, 96.6, 2), (32, 95.4, 2)], -11, 11, SHELL, 1.2, 2)]
    ribs += [lathe('bolt', [(90, 3.4), (97.4, 3.4), (98.2, 2.6)], BRIGHT, axis='Z', at=40, y=y, sides=18) for y in (-6.6, 6.6)]
    cap = slab('cap', [(66, 72), (154, 72), (154, 82, 3), (66, 82, 3)], 19, 31, SHELL, 1.4, 2)
    latch = slab('latch', [(-64, 75, 3), (-42, 75, 3), (-42, 83, 3), (-64, 83, 3)], -25, -16, DARK, 1.6, 2)
    hinge = lathe('hinge', [(-23, 3), (-22.4, 4.4), (22.4, 4.4), (23, 3)], DARK, z=74, axis='Y', at=166, sides=20)
    return [cover, arm, *pawls, pin, *ribs, panel, cap, latch, hinge, *[rivet('rivet', x, 80, -1, 20.6, 2, SHELL, 0.8) for x in (62, 104, 136)]]


def handle():
    stem = slab('stem', [(150, 38, 2), (170, 38, 2), (170, 50, 2), (150, 50, 2)], -30, -20, DARK, 1.4, 2)
    knob = lathe('knob', [(-47, 5), (-46, 7), (-42, 8), (-34, 7), (-30, 8), (-28, 7)], DARK, z=44, axis='Y', at=160, sides=26)
    return [stem, knob]


def bolt():
    body = slab('bolt', [(80, 34, 1), (172, 34, 1), (172, 52, 2), (80, 52, 2)], -19.6, 8, BRIGHT, 1.2, 2)
    cut(body, lathe('groove', [(120, 4), (160, 4)], DARK, y=-20.6, z=43, sides=16))
    return [body]


def trigger():
    return [slab('blade', [(33, 18, 3), (43, 18, 3), (47, 6, 6), (45, -7, 9), (49.6, -19, 2), (46.8, -20.4, 1), (40.6, -8, 8), (41, 4, 6), (34, 12, 4)], -4.8, 4.8, DARK, 1.4, 2)]


def can():
    body = block('can', (50, 166), (27, 93), (-86, 12), OLIVE, 4, 3)
    made = [body]
    for way in (-1, 1):
        face = 60 + way * 33
        panel = slab('panel', [(60, -76, 6), (156, -76, 6), (156, 2, 6), (60, 2, 6)], *sorted((face - way * 1, face + way * 1.6)), OLIVE, 1.4, 2)
        cut(panel, slab('inner', [(65, -71, 4), (151, -71, 4), (151, -3, 4), (65, -3, 4)], *sorted((face + way * 0.5, face + way * 5)), OLIVE, 0))
        made.append(panel)
    made += [block('bead', (166, 167.6), (32, 88), (z, z + 4), OLIVE, 1.2, 2) for z in (-68, -14)]
    made += [block('bead', (48.4, 50), (32, 88), (z, z + 4), OLIVE, 1.2, 2) for z in (-68, -14)]
    lid = block('lid', (47, 169), (24, 96), (8, 21), OLIVE, 3, 3)
    cut(lid, block('mouth', (66, 150), (20, 50), (14, 30), DARK, 0))
    clasp = slab('clasp', [(44.6, 17), (47.6, 17), (47.6, -22, 1), (43, -24, 2), (43, -10, 3)], 48, 72, DARK, 0.9, 2)
    loop = strap('loop', [(80, 21), (84, 26, 4), (136, 26, 4), (140, 21)], 13, 2.4, DARK, y=70, bevel=0.7)
    hook = slab('hook', [(70, 4, 2), (146, 4, 2), (146, 19, 2), (70, 19, 2)], 23, 28, DARK, 1, 2)
    return [*made, lid, clasp, loop, hook]


def belt():
    made = []
    spots = [(-7, 66.6), (6, 67.4), (19, 67), (32, 63.6), (42, 54.4), (46, 42), (46.6, 29), (46, 16.4)]
    for y, z in spots:
        made += rifle(ROUND, y, z, BRASS, COPPER, 12)
    for (y, z), (far, low) in zip(spots, spots[1:]):
        turn = math.atan2(low - z, far - y)
        middle, height = (y + far) / 2, (z + low) / 2
        for x in (ROUND - 22, ROUND - 4):
            link = block('link', (x, x + 11), (-6.6, 6.6), (-1.1, 1.1), DARK, 0.7)
            for vert in link.data.vertices:
                _, side, up = vert.co * 1000
                up += 5.2
                vert.co.y = (middle + side * math.cos(turn) - up * math.sin(turn)) * MM
                vert.co.z = (height + side * math.sin(turn) + up * math.cos(turn)) * MM
            made.append(link)
    for y, z in spots[:-1]:
        made.append(lathe('loop', [(ROUND - 21, 6.7), (ROUND - 12, 6.7)], DARK, y=y, z=z, sides=14))
    return made


made = {
    'body': [*receiver(), *lower(), *stock(), *front(), *bipod(), *sights(), *carry()],
    'lid': lid(), 'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': can(), 'rounds': belt(),
}
marks = {
    'finger': (53 * MM, 0, -6 * MM), 'rightGrip': (-9 * MM, 0, -20 * MM), 'magazine': (108 * MM, 60 * MM, -34 * MM), 'leftGrip': (286 * MM, 0, 3 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (126 * MM, -23 * MM, 43 * MM),
    'sights': (-87 * MM, 0, 104.4 * MM), 'pull': (160 * MM, -58 * MM, 46 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 74 * MM, 'pull': 'R'}
facts = {'held': [25, -86, 95, 20, 108]}
work('m60', made, paints, marks, notes, {'trigger': (38 * MM, 0, 16 * MM), 'lid': (166 * MM, 0, 74 * MM)}, {'action': 0.8, 'rounds': 0.55, 'bolt': 0.7, 'mag': 0.8}, {'trigger': ('body',), 'bolt': ('body',), 'body': ('trigger', 'lid'), 'lid': ('body',), 'mag': ('rounds',)}, facts)
