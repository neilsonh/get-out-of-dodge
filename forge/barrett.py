import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import fifty
from shapes import MM, block, bridge, cut, lathe, loft, place, rivet, run, slab, strap
from smithy import work

BORE, GLASS = 56, 128
MUZZLE = 770

pack.clear()
left = etched('left', [('CAL .50  M82A1', -80, 55, 8.4), ('SER. NO. 2719', -80, 43.6, 6)], (-300, 30), (200, 84), 1)
shell = enamel('shell', (0.064, 0.065, 0.067), rough=0.48, wear=1.1, marks=(left,))
dark = enamel('dark', (0.042, 0.042, 0.043), rough=0.4, wear=1.0)
tubing = enamel('tubing', (0.034, 0.0345, 0.0355), rough=0.42, wear=0.6, under=(0.3, 0.3, 0.31))
plastic = polymer('plastic', (0.032, 0.032, 0.032), rough=0.5)
rubber = polymer('rubber', (0.013, 0.0125, 0.0125), rough=0.74, grain=0.6, wear=0.4)
barrel_ = steel('barrel', (0.096, 0.096, 0.097), rough=0.36, wear=0.9, soft=0.4)
bright = steel('bright', (0.33, 0.325, 0.315), bare=(0.52, 0.51, 0.49), rough=0.28, wear=0.7, warm=(0.22, 0.2, 0.18))
lens = plain('lens', (0.012, 0.018, 0.04), 0.05, 0.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, dark, tubing, plastic, rubber, barrel_, bright, lens, brass, copper]
SHELL, DARK, TUBING, PLASTIC, RUBBER, BARREL, BRIGHT, LENS, BRASS, COPPER = (paint.material for paint in paints)


def upper():
    outline = [(-20, 36, 2), (20, 36, 2), (21, 46), (21, 73, 6), (13, 83, 6), (-13, 83, 6), (-21, 73, 6), (-21, 46)]
    inner = [(-17, 39, 2), (17, 39, 2), (18, 46), (18, 72, 5), (11, 79.6, 5), (-11, 79.6, 5), (-18, 72, 5), (-18, 46)]
    tube = run('upper', outline, -300, 306, SHELL, 1, 2)
    cut(tube, run('hollow', inner, 192, 302, DARK, 0))
    cut(tube, slab('port', [(76, 46, 4), (158, 46, 4), (158, 70, 4), (76, 70, 4)], -34, -8, DARK, 0))
    for way in (-1, 1):
        low, high = sorted((way * 10, way * 30))
        cut(tube, *[slab('vent', [(x, 45, 4.4), (x + 9, 45, 4.4), (x + 9, 70, 4.4), (x, 70, 4.4)], low, high, SHELL, 0) for x in range(206, 290, 16)])
        cut(tube, *[slab('dent', [(x, 47, 3), (x + 34, 47, 3), (x + 34, 69, 3), (x, 69, 3)], *sorted((way * 19.6, way * 30)), SHELL, 0) for x in (-284, -240)])
    made = [tube]
    for way in (-1, 1):
        made.append(slab('bead', [(-196, 74, 1.4), (64 if way < 0 else 190, 74, 1.4), (64 if way < 0 else 190, 77, 1.4), (-196, 77, 1.4)], *sorted((way * 17, way * 20.6)), SHELL, 0.8, 2))
        made += [rivet('bolt', x, 41.6, way, 20.6, 2.8, DARK, 0.9) for x in (-292, -180, 184, 298)]
    rail = slab('rail', [(-152, 82), (152, 82), (152, 90), (-152, 90)], -10.6, 10.6, DARK, 1.2, 1)
    cut(rail, *[block('gap', (x, x + 5.4), (-20, 20), (86.6, 95), DARK, 0) for x in range(-144, 144, 10)])
    return [*made, rail]


def lower():
    pan = slab('pan', [(-300, 39), (-300, 2, 8), (-272, -6, 8), (-214, 2, 10), (-120, 12, 12), (-66, 12, 6), (-50, 5, 5), (70, 5, 3), (76, 9), (184, 9, 5), (204, 26, 6), (204, 39)], -18.4, 18.4, SHELL, 2, 2)
    cut(pan, block('well', (86, 176), (-14.6, 14.6), (-10, 60), DARK, 0))
    for way in (-1, 1):
        cut(pan, slab('panel', [(-286, 30, 4), (-286, 8, 6), (-268, 3, 6), (-206, 11, 8), (-128, 20, 6), (-84, 21, 4), (-84, 30, 4)], *sorted((way * 16.6, way * 30)), SHELL, 0))
    lips = slab('lips', [(80, 12), (82, 2, 2), (180, 2, 2), (182, 12)], -19.6, 19.6, SHELL, 1.4, 2)
    cut(lips, block('well', (86, 176), (-14.6, 14.6), (-10, 60), DARK, 0))
    bow = strap('bow', [(18, 6), (20, -17, 9), (32, -26, 11), (64, -26, 12), (75, -11, 8), (78, 7)], 13, 2.8, SHELL, bevel=0.8, curve=7)
    grip = loft('grip', [(z, x, wide, deep, power) for z, x, wide, deep, power in ((9, -4, 14, 26, 4), (1, -5, 14.6, 25, 3.6), (-10, -9, 15.4, 22, 3), (-26, -14, 16.2, 22, 2.8), (-46, -20.4, 16.8, 22.4, 2.7), (-68, -27.4, 16.8, 23, 2.7), (-88, -33.4, 17.2, 25, 3), (-96, -35.8, 16.8, 25, 3), (-98, -36.2, 15, 23, 3))], PLASTIC, 36, 4, across='Z')
    for way in (-1, 1):
        cut(grip, *[slab('line', [(-52 - i * 1.9, -22 - i * 5), (6 - i * 1.9, -22 - i * 5), (6 - i * 1.9, -23.4 - i * 5), (-52 - i * 1.9, -23.4 - i * 5)], *sorted((way * 15.4, way * 26)), PLASTIC, 0) for i in range(13)])
    rear = loft('rear', [(z, x, wide, deep, power) for z, x, wide, deep, power in ((8, -196, 11, 20, 3.4), (-2, -196, 11.6, 18, 3.2), (-20, -196.6, 12, 16, 3), (-44, -197, 12.4, 16.4, 3), (-58, -197, 12.6, 17.4, 3), (-61, -197, 11, 15.6, 3))], PLASTIC, 28, 3, across='Z')
    hub = lathe('hub', [(17, 7.4), (20.4, 7.4), (21.4, 6)], DARK, z=20, axis='Y', at=-14, sides=24)
    arm = slab('arm', [(-18, 24, 3), (-10, 24, 3), (12, 19, 2.6), (12, 14, 2.6), (-16, 15, 3)], 20, 23.4, DARK, 1, 2)
    pins = [lathe('pin', [(-20, 3), (-19.4, 4.2), (19.4, 4.2), (20, 3)], BRIGHT, z=z, axis='Y', at=x, sides=20) for x, z in ((-74, 27), (60, 18), (194, 30))]
    latch = slab('latch', [(78, 4), (84, 4), (83, -14, 2), (77, -18, 2), (75, -14, 2)], -8, 8, DARK, 1, 2)
    return [pan, lips, bow, grip, rear, hub, arm, *pins, latch]


def butt():
    pad = loft('pad', [(-299, 33, 18, 38, 4), (-302, 32.6, 20.4, 41, 4), (-318, 32, 20.8, 42.4, 4), (-330, 32, 20, 41.6, 4), (-334, 32, 17, 38.4, 4)], RUBBER, 40, 2)
    cut(pad, *[block('line', (-340, -330.6), (-30, 30), (z, z + 2.6), RUBBER, 0) for z in range(-2, 70, 9)])
    cut(pad, *[slab('cell', [(-325, z, 1.6), (-308, z, 1.6), (-308, z + 4.4, 1.6), (-325, z + 4.4, 1.6)], *sorted((way * 18.6, way * 30)), RUBBER, 0) for z in range(2, 62, 9) for way in (-1, 1)])
    cheek = slab('cheek', [(-292, 80), (-292, 88, 5), (-284, 94, 6), (-176, 94, 6), (-166, 86, 5), (-164, 80)], -13.6, 13.6, RUBBER, 4, 3)
    return [pad, cheek]


def front():
    pipe = lathe('barrel', [(296, 22), (300, 22), (302, 17.4), (330, 17), (344, 16.4), (640, 13.4), (690, 13)], BARREL, z=BORE, sides=48)
    for k in range(8):
        angle = math.tau * k / 8 + math.pi / 8
        cut(pipe, lathe('flute', [(356, 1.6), (364, 4.4), (640, 4.4), (650, 1.6)], BARREL, y=math.cos(angle) * 18.2, z=BORE + math.sin(angle) * 18.2, sides=12))
    nut = lathe('nut', [(284, 17), (308, 17), (310, 15.6)], DARK, z=BORE, sides=8)
    mesh = bmesh.new()
    rows = [(684, 14, 12), (690, 17, 14), (702, 27, 14.4), (715, 27, 14.4), (719, 18, 14), (725, 18, 14), (740, 28, 14.6), (762, 28, 14.6), (769, 23, 13), (MUZZLE, 22, 12)]
    bridge(mesh, [[(x, wide * a, BORE + tall * b) for a, b in ((-1, -0.62), (-0.86, -1), (0.86, -1), (1, -0.62), (1, 0.62), (0.86, 1), (-0.86, 1), (-1, 0.62))] for x, wide, tall in rows])
    brake = place('brake', mesh, DARK)
    cut(brake, *[slab('mouth', [(x, BORE - 8.6, 2), (x + deep, BORE - 8.6, 2), (x + deep, BORE + 8.6, 2), (x, BORE + 8.6, 2)], *sorted((way * 11, way * 40)), DARK, 0) for x, deep in ((703, 9), (742, 13)) for way in (-1, 1)])
    cut(brake, lathe('bore', [(700, 7.4), (764, 7.4), (771, 9.4)], DARK, z=BORE, sides=26))
    return [pipe, lathe('core', [(190, 15), (290, 15)], BARREL, z=BORE, sides=32), nut, brake, lathe('screw', [(BORE + 12, 3), (BORE + 15, 2.6)], BRIGHT, axis='Z', at=722, sides=14)]


def bipod():
    made = [slab('hub', [(262, 24, 4), (296, 24, 4), (296, 40), (262, 40)], -20, 20, SHELL, 2, 2)]
    for way in (-1, 1):
        made.append(lathe('knuckle', [(way * 24 - 6, 7.4), (way * 24 - 5, 9), (way * 24 + 5, 9), (way * 24 + 6, 7.4)], DARK, z=33, axis='Y', at=281, sides=26))
        leg = slab('leg', [(284, 39, 3), (284, 28, 3), (120, 19, 3), (108, 20, 3), (108, 29, 3), (120, 31, 3)], *sorted((way * 21.4, way * 28)), SHELL, 1.6, 2)
        cut(leg, slab('trough', [(262, 34.6, 1.6), (262, 31.6, 1.6), (134, 23.6, 1.6), (134, 26.8, 1.6)], *sorted((way * 26.6, way * 36)), DARK, 0))
        made += [leg, slab('foot', [(114, 31, 3), (114, 17, 3), (92, 13, 3), (86, 16, 3), (88, 26, 3)], *sorted((way * 20.6, way * 29.6)), DARK, 1.6, 2)]
    return made


def scope():
    tube = lathe('scope', [(-130, 17), (-128, 19), (-104, 19.4), (-102, 18.4), (-88, 18.4), (-72, 13), (76, 13), (112, 24), (118, 26.4), (166, 27), (169, 26.4), (170, 24.6)], TUBING, z=GLASS, sides=56)
    cut(tube, lathe('hood', [(150, 24), (175, 24)], DARK, z=GLASS, sides=48), lathe('hood', [(-135, 16), (-122, 16)], DARK, z=GLASS, sides=40))
    made = [tube, lathe('glass', [(149.4, 24.4), (151, 23), (152.6, 14), (153, 1)], LENS, z=GLASS, sides=48), lathe('glass', [(-124, 1), (-123.6, 10), (-122.4, 15.6), (-121, 16.4)], LENS, z=GLASS, sides=40)]
    ribs = lathe('ribs', [(-118, 19), (-117.4, 20.6), (-107.6, 20.6), (-107, 19)], RUBBER, z=GLASS, sides=48)
    cut(ribs, *[lathe('nick', [(-122, 1.1), (-100, 1.1)], RUBBER, y=math.cos(math.tau * k / 24) * 20.8, z=GLASS + math.sin(math.tau * k / 24) * 20.8, sides=8) for k in range(24)])
    saddle = slab('saddle', [(-8, 113, 4), (26, 113, 4), (26, 143, 4), (-8, 143, 4)], -15, 15, TUBING, 4, 3)
    knobs = [lathe('knob', [(141, 10), (143, 12), (156, 12), (157.6, 10.6)], TUBING, axis='Z', at=9, sides=36), lathe('knob', [(-31, 10.6), (-29.4, 12), (-17, 12), (-14, 10)], TUBING, z=GLASS, axis='Y', at=9, sides=36)]
    for k in range(24):
        turn = math.tau * k / 24
        made += [lathe('grip', [(144, 0.7), (155, 0.7)], TUBING, y=math.sin(turn) * 12, axis='Z', at=9 + math.cos(turn) * 12, sides=6)]
    rings = []
    for x in (-54, 62):
        ring = lathe('ring', [(x - 9, 14.6), (x - 8, 16.4), (x + 8, 16.4), (x + 9, 14.6)], DARK, z=GLASS, sides=44)
        foot = slab('foot', [(x - 11, 86), (x + 11, 86), (x + 8.6, 118), (x - 8.6, 118)], -10, 10, DARK, 1.8, 2)
        lugs = [slab('lug', [(x - 8.6, GLASS - 5, 1), (x + 8.6, GLASS - 5, 1), (x + 8.6, GLASS + 5, 1), (x - 8.6, GLASS + 5, 1)], *sorted((way * 14, way * 20.4)), DARK, 1, 2) for way in (-1, 1)]
        heads = [lathe('head', [(GLASS + 5, 2.4), (GLASS + 7, 2.2)], BRIGHT, y=way * 17.6, axis='Z', at=x + side, sides=12) for way in (-1, 1) for side in (-5, 5)]
        clamp = lathe('clamp', [(-17, 5), (-16, 6.4), (-10, 6.4)], DARK, z=93, axis='Y', at=x, sides=20)
        rings += [ring, foot, *lugs, *heads, clamp]
    return [*made, ribs, saddle, *knobs, *rings]


def carrier():
    body = slab('carrier', [(70, 45, 1), (166, 45, 1), (166, 71, 2), (70, 71, 2)], -18, 10, BRIGHT, 1.4, 2)
    cut(body, slab('claw', [(116, 55, 1), (172, 55, 1), (172, 60, 1), (116, 60, 1)], -24, -15.6, DARK, 0))
    stem = lathe('stem', [(-48, 3), (-47, 5), (-20, 5), (-14, 5)], BRIGHT, z=64, axis='Y', at=142, sides=20)
    knob = lathe('knob', [(-57, 5), (-55, 7.4), (-46, 7.8), (-38, 6.4), (-36, 5)], DARK, z=64, axis='Y', at=142, sides=26)
    return [body, stem, knob]


def trigger():
    return [slab('blade', [(33, 16, 3), (43, 16, 3), (47, 4, 6), (45, -9, 9), (49.6, -20, 2), (46.8, -21.4, 1), (40.6, -10, 8), (41, 2, 6), (34, 10, 4)], -5, 5, DARK, 1.4, 2)]


def magazine():
    box = slab('box', [(90, 34), (88, -92, 2), (172, -92, 2), (172, 34)], -13.6, 13.6, SHELL, 2.4, 3)
    cut(box, block('mouth', (94, 168), (-10, 10), (22, 50), DARK, 0))
    made = [box]
    for way in (-1, 1):
        made += [slab('rib', [(x, -4, 2.4), (x - 1, -80, 2.4), (x + 5, -80, 2.4), (x + 6, -4, 2.4)], *sorted((way * 12.8, way * 15)), SHELL, 1, 2) for x in (102, 122, 142, 158)]
        cut(box, *[lathe('hole', [(way * 8, 2.4), (way * 20, 2.4)], DARK, z=z, axis='Y', at=x, sides=14) for x, z in ((117, -20), (117, -44), (117, -68))])
    floor = slab('floor', [(85, -91, 1), (175, -91, 1), (177, -98, 2), (83, -98, 2)], -16, 16, SHELL, 1.4, 2)
    return [*made, floor, block('follower', (96, 166), (-9, 9), (8, 12), DARK, 1)]


made = {
    'body': [*upper(), *lower(), *butt(), *front(), *bipod(), *scope()],
    'action': carrier(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*fifty(125, -3, 27, BRASS, COPPER), *fifty(125, 3, 14, BRASS, COPPER)],
}
marks = {
    'finger': (53 * MM, 0, -8 * MM), 'rightGrip': (-9 * MM, 0, -20 * MM), 'magazine': (131 * MM, 0, -30 * MM), 'leftGrip': (232 * MM, 0, 10 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (116 * MM, -22 * MM, 58 * MM),
    'sights': (-130 * MM, 0, GLASS * MM), 'pull': (142 * MM, -67 * MM, 65 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 72 * MM, 'pull': 'R'}
work('barrett', made, paints, marks, notes, {'trigger': (38 * MM, 0, 14 * MM)}, {'action': 0.7, 'rounds': 0.5, 'mag': 0.85}, {'trigger': ('body',), 'action': ('body',), 'body': ('trigger',)})
