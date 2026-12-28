import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, plain, polymer, steel
from rounds import pistol
from shapes import MM, block, cut, lathe, loft, rivet, slab, strap
from smithy import work

BORE = 52
MUZZLE = 455

pack.clear()
left = etched('left', [('MP 40', -36, 57, 6), ('43', -6, 57, 6), ('S', 108, 60, 5), ('7183', 142, 8, 5)], (-70, 0), (170, 70), 1)
frame = steel('frame', (0.098, 0.097, 0.095), rough=0.38, wear=1.9, warm=(0.12, 0.105, 0.09), marks=(left,), ridge=4)
dark = steel('dark', (0.07, 0.069, 0.069), rough=0.4, wear=1.6)
tube = steel('tube', (0.084, 0.083, 0.082), rough=0.32, wear=0.8, soft=0.4)
strut = steel('strut', (0.092, 0.091, 0.089), rough=0.4, wear=1.4, warm=(0.125, 0.105, 0.085))
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.26, wear=0.6, warm=(0.27, 0.25, 0.22))
tin = steel('tin', (0.12, 0.118, 0.115), rough=0.4, wear=0.9, warm=(0.13, 0.115, 0.1))
bakelite = polymer('bakelite', (0.062, 0.021, 0.0105), rough=0.33, grain=0.25, wear=1.5, dust=0.7)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [frame, dark, tube, strut, bright, tin, bakelite, brass, copper]
FRAME, DARK, TUBE, STRUT, BRIGHT, TIN, BAKELITE, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    line = [(-86, 15.4), (-85, 16.8), (-83, 17.8), (-76, 17.8), (-75, 17.2), (-74, 17.2), (-72, 18.4), (-62, 18.4), (-60, 17.4), (182, 17.4), (184, 19), (188, 19), (188.4, 17.4), (190, 17.4), (190.4, 19), (205, 19), (205.4, 17.4), (207, 17.4), (207.4, 19), (212, 19), (214, 17), (226, 14)]
    body = lathe('receiver', line, FRAME, z=BORE, sides=60)
    grooves = []
    for i in range(9):
        turn = math.radians(-20 + i * 27.5)
        y, z = math.cos(turn) * 18.6, math.sin(turn) * 18.6
        grooves.append(lathe('flute', [(-52, 0.4), (-46, 2.2), (54, 2.2), (60, 0.4)], FRAME, y=y, z=BORE + z, sides=12))
    cut(body, *grooves)
    cut(body, lathe('tunnel', [(60, 14.6), (200, 14.6)], DARK, z=BORE, sides=40))
    cut(body, slab('port', [(112, 45, 4), (168, 45, 4), (168, 64, 4), (112, 64, 4)], -26, -8, DARK, 0))
    cut(body, slab('track', [(56, 53.6, 2), (150, 53.6, 2), (150, 60.4, 2), (68, 60.4), (68, 66, 2), (56, 66, 2)], 9, 26, DARK, 0))
    cut(body, lathe('dish', [(-90, 14), (-81, 14), (-80.4, 13.4)], DARK, z=BORE, sides=60))
    cut(body, *[lathe('knurl', [(-90, 1), (-77, 1)], FRAME, y=math.cos(math.tau * i / 36) * 18.2, z=BORE + math.sin(math.tau * i / 36) * 18.2, sides=6) for i in range(36)])
    disc = lathe('disc', [(-83.4, 10), (-83, 11.6), (-80, 12.4)], STRUT, z=BORE, sides=48)
    cut(disc, lathe('ring', [(-90, 8.6), (-82.4, 8.6)], DARK, z=BORE, sides=40))
    boss = lathe('boss', [(-86, 5), (-85.4, 6), (-80, 6.4)], BRIGHT, z=BORE, sides=36)
    cut(boss, block('slit', (-90, -84.6), (-8, 8), (BORE - 0.9, BORE + 0.9), DARK, 0))
    dots = [lathe('dot', [(-83.4, 1.1), (-82, 1.4)], BRIGHT, y=math.cos(math.radians(a)) * 7.4, z=BORE + math.sin(math.radians(a)) * 7.4, sides=12) for a in (45, 135, 225, 315)]
    nut = lathe('nut', [(212, 15), (213, 16.4), (227, 16.4), (229, 14)], DARK, z=BORE, sides=8)
    return [body, disc, boss, *dots, nut]


def well():
    body = slab('well', [(116, 44), (118, 6, 3), (114, -8, 3), (118, -24, 3), (164, -24, 3), (168, -8, 3), (164, 6, 3), (166, 44)], -15, 15, FRAME, 2.4, 3)
    cut(body, block('mouth', (124, 158), (-11.4, 11.4), (-40, 46), DARK, 0))
    ribs = [slab('rib', [(124, z, 1), (158, z, 1), (158, z + 3, 1), (124, z + 3, 1)], *sorted((way * 14.4, way * 16.4)), FRAME, 0.8, 2) for z in (-18, -11, 14, 21) for way in (-1, 1)]
    press = lathe('press', [(-19, 7), (-18, 8), (-13, 8)], DARK, z=2, axis='Y', at=141, sides=30)
    cut(press, *[lathe('line', [(-20, r), (-18.2, r), (-18.2, r - 1), (-20, r - 1)], DARK, z=2, axis='Y', at=141, sides=24) for r in (6, 3.6)])
    return [body, *ribs, press]


def lower():
    body = slab('lower', [(-70, 38), (-70, 26, 5), (-52, 13, 7), (-36, 8, 4), (74, 8, 4), (92, 17, 6), (182, 21, 4), (190, 38)], -14.6, 14.6, BAKELITE, 3.4, 4)
    cut(body, *[slab('panel', [(-52, 32, 3), (-46, 19, 5), (70, 15, 4), (86, 24, 4), (110, 26, 3), (110, 32, 3)], *sorted((way * 13.8, way * 18)), BAKELITE, 0) for way in (-1, 1)])
    cut(body, block('slot', (22, 52), (-4, 4), (0, 20), DARK, 0))
    plate = slab('plate', [(-70, 36), (188, 36), (188, 41), (-70, 41)], -13, 13, FRAME, 0.8, 2)
    pins = [rivet('pin', x, z, way, 14, 3.2, BRIGHT, 1) for way in (-1, 1) for x, z in ((62, 25), (-26, 26))]
    bow = strap('bow', [(12, 10), (12, -8, 8), (24, -20, 8), (56, -20, 8), (70, -10, 6), (74, 10)], 11, 3, FRAME, bevel=1, curve=7)
    rows = [(10, -9, 11, 20, 3), (2, -10, 12.6, 20, 2.8), (-14, -14.6, 14, 19, 2.6), (-34, -21, 14.8, 19.6, 2.5), (-56, -29, 15.2, 20.6, 2.5), (-78, -37, 15.6, 21.6, 2.6), (-90, -41, 15, 21, 2.8), (-95, -42.6, 12.6, 18.6, 2.8)]
    grip = loft('grip', rows, BAKELITE, 40, 4, across='Z')
    cut(grip, *[slab('line', [(-50 - i * 2.6, -20 - i * 8), (-10 - i * 2.6, -20 - i * 8), (-10 - i * 2.6, -18.2 - i * 8), (-50 - i * 2.6, -18.2 - i * 8)], *sorted((way * 14.4, way * 20)), BAKELITE, 0) for i in range(8) for way in (-1, 1)])
    core = slab('core', [(-24, 12), (-54, -88, 4), (-52, -92, 2), (-28, -88), (0, 8)], -5, 5, FRAME, 1, 2)
    return [body, plate, *pins, bow, grip, core]


def stock():
    hub = lathe('hub', [(-25, 8), (-24, 10), (24, 10), (25, 8)], DARK, z=20, axis='Y', at=-58, sides=40)
    button = lathe('button', [(24, 6), (27, 6), (28, 5)], BRIGHT, z=20, axis='Y', at=-58, sides=30)
    made = [hub, button]
    for way in (-1, 1):
        y = way * 20
        arm = slab('arm', [(-54, 14, 3), (-54, 26, 3), (-190, 20, 2), (-326, 8, 3), (-326, 0, 3), (-190, 9.4, 2)], y - 2.6, y + 2.6, STRUT, 1.2, 2)
        cut(arm, slab('dent', [(-74, 17.6, 2), (-74, 22, 2), (-184, 17.6, 2), (-184, 12.6, 2)], *sorted((way * 21.6, way * 26)), STRUT, 0))
        made += [arm, lathe('knee', [(y - 4, 7), (y - 3, 8.4), (y + 3, 8.4), (y + 4, 7)], DARK, z=15, axis='Y', at=-190, sides=32)]
    bar = lathe('bar', [(-21, 3.4), (21, 3.4)], DARK, z=15, axis='Y', at=-190, sides=20)
    pivot = lathe('pivot', [(-24, 4), (-23, 5.4), (23, 5.4), (24, 4)], DARK, z=4, axis='Y', at=-322, sides=28)
    plate = strap('plate', [(-314, 38), (-326, 34, 8), (-334, 8, 18), (-334, -28, 14), (-322, -58, 8), (-312, -62)], 28, 3.4, STRUT, bevel=1.2, curve=8)
    rib = strap('rib', [(-318, 32), (-329, 8, 14), (-329, -26, 12), (-318, -54)], 6, 4, STRUT, bevel=1, curve=7)
    return [*made, bar, pivot, plate, rib]


def barrel():
    pipe = lathe('barrel', [(214, 12), (240, 10.8), (300, 9.8), (430, 8.4), (431, 10.4), (435, 10.4), (435.3, 9.4), (436.6, 9.4), (436.9, 10.4), (440, 10.4), (440.3, 9.4), (441.6, 9.4), (441.9, 10.4), (446, 10.4), (447, 8.6), (MUZZLE - 1, 8.6), (MUZZLE, 7.6)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(390, 4.6), (MUZZLE - 2, 4.6), (MUZZLE + 1, 6)], DARK, z=BORE, sides=28))
    rest = slab('rest', [(232, 43), (232, 34, 3), (392, 32, 3), (402, 24, 3), (412, 26, 3), (412, 42, 2), (404, 43)], -5.6, 5.6, BAKELITE, 1.6, 3)
    foot = slab('foot', [(398, 45), (398, 22, 3), (410, 22, 3), (414, 30, 3), (414, 45)], -7, 7, DARK, 1.4, 2)
    base = slab('base', [(408, 58), (436, 58), (432, 68, 2), (412, 68, 2)], -6, 6, DARK, 1, 2)
    hood = lathe('hood', [(412, 9), (413, 10), (431, 10), (432, 9)], DARK, z=75, sides=40)
    cut(hood, lathe('hollow', [(400, 8.2), (440, 8.2)], DARK, z=75, sides=36))
    post = slab('post', [(420, 66), (425, 66), (423.6, 78), (421.4, 78)], -1.2, 1.2, DARK, 0.2)
    loop = strap('loop', [(222, 40), (218, 26, 6), (240, 26, 6), (236, 40)], 4, 3.2, DARK, y=0, bevel=0.9)
    return [pipe, rest, foot, base, hood, post, loop]


def sights():
    base = slab('base', [(66, 66), (104, 66), (102, 73, 2), (70, 73, 2)], -10, 10, DARK, 1.2, 2)
    ears = [slab('ear', [(70, 72), (70, 81, 3), (80, 81, 4), (92, 72)], *sorted((way * 7.4, way * 9.8)), DARK, 0.7, 2) for way in (-1, 1)]
    leaf = slab('leaf', [(74, 71), (77, 71), (77, 80, 1), (74, 80, 1)], -7, 7, DARK, 0.5, 2)
    cut(leaf, slab('notch', [(60, 77.6), (90, 77.6), (90, 84), (60, 84)], -1.8, 1.8, DARK, 0))
    return [base, *ears, leaf]


def action():
    body = lathe('bolt', [(100, 13), (101, 14.2), (168, 14.2), (169, 13)], BRIGHT, z=BORE, sides=44)
    stem = lathe('stem', [(12, 4.2), (30, 4.2)], BRIGHT, z=57, axis='Y', at=122, sides=20)
    knob = lathe('knob', [(28, 4.4), (30, 5.6), (42, 6.2), (45, 5.4), (46, 3.6)], BRIGHT, z=57, axis='Y', at=122, sides=30)
    return [body, stem, knob]


def trigger():
    return [slab('blade', [(28, 14, 3), (40, 14, 3), (43, 3, 6), (40, -7, 8), (44, -16, 2), (41.4, -17, 1), (35, -7, 8), (36, 3, 6), (29, 9, 4)], -3.6, 3.6, BRIGHT, 1.3, 2)]


def magazine():
    body = slab('magbody', [(125, 30), (125, -180), (156, -180), (156, 30)], -10.4, 10.4, TIN, 3, 4)
    cut(body, block('mouth', (128, 153), (-6.6, 6.6), (20, 40), DARK, 0))
    ribs = [slab('rib', [(x, -30, 1.6), (x + 4, -30, 1.6), (x + 4, -170, 1.6), (x, -170, 1.6)], *sorted((way * 9.8, way * 11.4)), TIN, 0.7, 2) for x in (131, 138.4, 145.8) for way in (-1, 1)]
    cut(body, *[lathe('hole', [(-14, 1.8), (-6, 1.8)], DARK, z=z, axis='Y', at=153, sides=14) for z in (-56, -90, -124, -158)])
    floor = slab('floor', [(121.6, -179, 1), (159.6, -179, 1), (159.6, -184, 1), (121.6, -184, 1)], -12.4, 12.4, TIN, 1, 2)
    return [body, *ribs, floor]


made = {'body': [*receiver(), *well(), *lower(), *stock(), *barrel(), *sights()], 'action': action(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*pistol(141, 3, 31, BRASS, COPPER), *pistol(141, -3, 24, BRASS, COPPER)]}
marks = {
    'finger': (38 * MM, 0, -4 * MM), 'rightGrip': (-14 * MM, 0, -20 * MM), 'magazine': (141 * MM, 0, -20 * MM), 'leftGrip': (206 * MM, 0, 22 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (140 * MM, -19 * MM, 55 * MM), 'sights': (76 * MM, 0, 79 * MM), 'pull': (122 * MM, 57 * MM, 57 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 62 * MM, 'pull': 'L'}
work('mp40', made, paints, marks, notes, {'trigger': (34 * MM, 0, 18 * MM)}, {'rounds': 0.6, 'action': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)})
