import math
import sys
from pathlib import Path

import bmesh

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, laminate, plain, polymer, steel
from rounds import rifle
from shapes import MM, block, bridge, cut, lathe, loft, place, rivet, run, slab, strap
from smithy import work

BORE = 50
MUZZLE = 707
ROUND = 112
DRUM = (76, 4)

pack.clear()
left = etched('left', [('MG 42', -46, 45, 8), ('4 7 1 9  c', 10, 45, 6.4), ('1944', 58, 45, 6.4)], (-96, 24), (110, 76), 1)
shell = enamel('shell', (0.084, 0.083, 0.079), rough=0.45, wear=1.25, marks=(left,))
dark = enamel('dark', (0.048, 0.048, 0.047), rough=0.4, wear=1.1)
bakelite = polymer('bakelite', (0.05, 0.02, 0.011), rough=0.34, grain=0.25, wear=0.8)
barrel_ = steel('barrel', (0.135, 0.133, 0.128), rough=0.32, wear=0.9, soft=0.4)
bright = steel('bright', (0.33, 0.325, 0.315), bare=(0.52, 0.51, 0.49), rough=0.28, wear=0.7, warm=(0.22, 0.2, 0.18))
field = enamel('field', (0.05, 0.056, 0.05), rough=0.5, wear=1.4, under=(0.32, 0.31, 0.29))
wood = laminate('wood')
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, dark, bakelite, barrel_, bright, field, wood, brass, copper]
SHELL, DARK, BAKELITE, BARREL, BRIGHT, FIELD, WOOD, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    tub = run('tub', [(-20, 23, 4), (20, 23, 4), (22, 32), (22, 70, 3), (17, 77, 3), (-17, 77, 3), (-22, 70, 3), (-22, 32)], -98, 198, SHELL, 1, 2)
    cut(tub, slab('port', [(92, 26, 4), (170, 26, 4), (170, 44, 4), (92, 44, 4)], -34, -8, DARK, 0))
    made = [tub]
    for way in (-1, 1):
        made.append(slab('press', [(-88, 57, 3.4), (176, 57, 3.4), (176, 64, 3.4), (-88, 64, 3.4)], *sorted((way * 20, way * 24)), SHELL, 1.6, 3))
        made.append(slab('press', [(-88, 29, 2.8), (74, 29, 2.8), (74, 35, 2.8), (-88, 35, 2.8)], *sorted((way * 19.6, way * 23.6)), SHELL, 1.4, 3))
        made += [rivet('rivet', x, 50, way, 21.8, 2.4, SHELL, 0.9) for x in (-88, -72, 184, 192)]
        made += [rivet('rivet', x, 69, way, 21.8, 2, SHELL, 0.8) for x in (-88, 186)]
        made += [rivet('rivet', x, 38, way, 21.8, 2.2, SHELL, 0.8) for x in (-88, 184, 192)]
    slot = slab('slot', [(30, 48.6, 1.8), (176, 48.6, 1.8), (176, 53.4, 1.8), (30, 53.4, 1.8)], -22.8, -21.4, DARK, 0.2)
    flap = slab('flap', [(88, 20, 2), (174, 20, 2), (174, 25, 2), (88, 25, 2)], -25, -14, DARK, 1, 2)
    tray = slab('tray', [(60, 60, 2), (156, 60, 2), (156, 74, 2), (60, 74, 2)], 14, 36, SHELL, 1.2, 2)
    cut(tray, block('hollow', (65, 151), (10, 60), (64, 90), DARK, 0))
    return [*made, slot, flap, tray]


def shroud():
    outline = [(-13, 26, 5), (13, 26, 5), (21, 33, 5), (21, 66, 5), (15, 75, 5), (-15, 75, 5), (-21, 66, 5), (-21, 33, 5)]
    inner = [(-11, 29, 4), (11, 29, 4), (18.4, 35, 4), (18.4, 65, 4), (13, 72.4, 4), (-13, 72.4, 4), (-18.4, 65, 4), (-18.4, 35, 4)]
    tube = run('shroud', outline, 194, 640, SHELL, 0.8, 2)
    cut(tube, run('hollow', inner, 200, 634, DARK, 0))
    for i in range(7):
        start = 226 + i * 57
        cut(tube, slab('vent', [(start, 53, 5.4), (start + 40, 53, 5.4), (start + 40, 64, 5.4), (start, 64, 5.4)], 10, 30, SHELL, 0))
        cut(tube, slab('vent', [(start, 35, 5), (start + 40, 35, 5), (start + 40, 45.4, 5), (start, 45.4, 5)], 10, 30, SHELL, 0))
        cut(tube, slab('vent', [(start, 34, 4.4), (start + 40, 34, 4.4), (start + 40, 43, 4.4), (start, 43, 4.4)], -30, -10, SHELL, 0))
    cut(tube, slab('change', [(222, 48, 6), (606, 48, 6), (606, 66, 6), (222, 66, 6)], -30, -10, SHELL, 0))
    pipe = lathe('barrel', [(196, 15), (230, 14), (232, 11.6), (420, 11), (620, 10), (650, 10)], BARREL, z=BORE, sides=28)
    ring = run('ring', [(y * 1.05, BORE + (z - BORE) * 1.05, r) for y, z, r in outline], 622, 642, SHELL, 1.4, 2)
    return [tube, pipe, ring]


def booster():
    cone = lathe('cone', [(640, 21), (646, 21.6), (656, 21.6), (658, 19), (664, 14.6), (676, 13.6), (682, 14.4), (700, 18.8), (705, 19), (MUZZLE, 17.4)], DARK, z=BORE, sides=40)
    cut(cone, lathe('bore', [(676, 7), (680, 9), (706, 14.4), (710, 14.4)], DARK, z=BORE, sides=32))
    for k in range(8):
        angle = math.tau * (k + 0.5) / 8
        hole = slab('hole', [(684, -2.6, 2.2), (697, -2.6, 2.2), (697, 2.6, 2.2), (684, 2.6, 2.2)], 10, 26, DARK, 0)
        for vert in hole.data.vertices:
            y, z = vert.co.y, vert.co.z
            vert.co.y = y * math.cos(angle) - z * math.sin(angle)
            vert.co.z = y * math.sin(angle) + z * math.cos(angle) + BORE * MM
        cut(cone, hole)
    catch = slab('catch', [(628, 74), (654, 72), (654, 76, 2), (630, 79, 2)], -4, 4, DARK, 1, 2)
    return [cone, catch, *[block('grip', (647, 655), (y - 1, y + 1), (BORE - 23, BORE - 20), DARK, 0.4) for y in (-6, -2, 2, 6)]]


def lower():
    house = slab('house', [(-92, 26), (-80, 13, 6), (-46, 6, 6), (30, 6), (72, 9, 4), (80, 26)], -15.6, 15.6, SHELL, 1.6, 2)
    grip = loft('grip', [(z, x, wide, deep, power) for z, x, wide, deep, power in ((9, -4, 13.4, 25, 4), (2, -5, 14, 24, 3.6), (-10, -9, 15.4, 21.6, 3), (-28, -15, 16, 21.4, 2.8), (-50, -22.4, 16.2, 21.6, 2.8), (-72, -29.4, 16.2, 22.4, 2.9), (-88, -34.4, 16.6, 24, 3.2), (-95, -36.6, 15.8, 23.6, 3.2), (-97, -37, 14.4, 22, 3.2))], BAKELITE, 36, 4, across='Z')
    for way in (-1, 1):
        cut(grip, *[slab('line', [(-32 - i * 2.8, -20 - i * 9), (0 - i * 2.8, -20 - i * 9), (0 - i * 2.8, -22 - i * 9), (-32 - i * 2.8, -22 - i * 9)], *sorted((way * 14.6, way * 26)), BAKELITE, 0) for i in range(8)])
    screws = [lathe('screw', [(way * 13, 5), (way * 16.6, 5), (way * 17.2, 4)], BRIGHT, z=-46, axis='Y', at=-21, sides=20) for way in (-1, 1)]
    for screw in screws:
        cut(screw, block('slit', (-30, -12), (-20, -16.6), (-46.7, -45.3), DARK, 0), block('slit', (-30, -12), (16.6, 20), (-46.7, -45.3), DARK, 0))
    bow = strap('bow', [(19, 8), (22, -16, 9), (34, -25, 11), (64, -25, 12), (75, -10, 8), (77, 10)], 13, 2.6, SHELL, bevel=0.8, curve=7)
    button = lathe('safe', [(-19, 4), (-18, 5.4), (18, 5.4), (19, 4)], DARK, z=10, axis='Y', at=-20, sides=22)
    pins = [lathe('pin', [(-17, 2.6), (-16.4, 3.8), (16.4, 3.8), (17, 2.6)], BRIGHT, z=z, axis='Y', at=x, sides=18) for x, z in ((-66, 19), (64, 18))]
    return [house, grip, *screws, bow, button, *pins]


def stock():
    cap = lathe('cap', [(-116, 20), (-114, 22.4), (-98, 22.4), (-96, 20)], DARK, z=49, sides=36)
    cut(cap, *[block('grip', (-120, -90), (-1.6, 1.6), (70, 76), DARK, 0)])
    body = loft('stock', [(x, z, wide, tall, power) for x, z, wide, tall, power in ((-112, 48.6, 18.6, 18.6, 2.2), (-122, 47.6, 18.4, 18.4, 2.2), (-150, 43, 17.4, 17, 2.3), (-184, 36, 17, 17.4, 2.4), (-216, 28.6, 17.4, 22, 2.6), (-250, 20.6, 18.6, 31, 2.8), (-288, 12.6, 20, 41.4, 3), (-324, 6.8, 21, 48.4, 3.2), (-327, 6.6, 20.6, 48, 3.2))], WOOD, 40, 5)
    shoe = loft('shoe', [(-326.6, 6.6, 20.8, 48.2, 3.2), (-328, 6.5, 21.4, 48.8, 3.2), (-331, 6.4, 21, 48.4, 3.2), (-332.4, 6.3, 19.6, 47, 3.2)], SHELL, 40, 1)
    ring = strap('ring', [(-262, -8), (-264, -26, 7), (-236, -20, 7), (-236, 0)], 5, 3.4, DARK, bevel=1)
    return [cap, body, shoe, ring]


def sights():
    base = slab('base', [(168, 74), (214, 74), (210, 82, 3), (176, 82, 3)], -13, 13, SHELL, 1.2, 2)
    leaf = slab('leaf', [(188, 80), (192, 80), (192, 114, 1), (188, 114, 1)], -11, 11, DARK, 0.8, 2)
    cut(leaf, slab('gap', [(180, 104), (200, 104), (200, 120), (180, 120)], -3.4, 3.4, DARK, 0), block('window', (180, 200), (-6, 6), (87, 98), DARK, 0))
    walls = [slab('wall', [(178, 80), (204, 80), (199, 97, 4), (187, 97, 4)], *sorted((way * 11.4, way * 14)), SHELL, 0.9, 2) for way in (-1, 1)]
    foot = slab('foot', [(570, 73), (604, 73), (598, 80, 2), (576, 80, 2)], -10, 10, SHELL, 1.2, 2)
    post = slab('post', [(583, 79), (593, 79), (589.6, 108, 0.8), (586.4, 108, 0.8)], -1.4, 1.4, DARK, 0.3)
    hood = [slab('ear', [(579, 79), (597, 79), (595, 106, 5), (581, 106, 5)], *sorted((way * 7.6, way * 9.8)), SHELL, 0.8, 2) for way in (-1, 1)]
    return [base, leaf, *walls, foot, post, *hood]


def bipod():
    hub = slab('hub', [(588, 12, 5), (616, 12, 5), (618, 27, 2), (586, 27, 2)], -17, 17, SHELL, 2, 2)
    made = [hub]
    for way in (-1, 1):
        made.append(lathe('knuckle', [(way * 18 - 6, 7), (way * 18 - 5, 8), (way * 18 + 5, 8), (way * 18 + 6, 7)], DARK, z=20, axis='Y', at=600, sides=24))
        leg = slab('leg', [(600, 25, 3), (600, 15, 3), (388, 6, 3), (376, 7, 3), (376, 15, 3), (390, 17, 3)], *sorted((way * 15, way * 23)), SHELL, 1.8, 2)
        cut(leg, *[slab('light', [(x, 12 + (x - 400) * 0.042, 2.6), (x + 40, 13.6 + (x - 400) * 0.042, 2.6), (x + 40, 18.4 + (x - 400) * 0.042, 2.6), (x, 16.8 + (x - 400) * 0.042, 2.6)], *sorted((way * 21, way * 30)), DARK, 0) for x in (404, 456, 508)])
        made += [leg, slab('foot', [(382, 17, 3), (382, 4, 3), (352, -4, 4), (344, 0, 4), (348, 8, 3), (366, 13, 3)], *sorted((way * 13, way * 25)), DARK, 1.6, 2)]
    return made


def lid():
    mesh = bmesh.new()

    def shape(x, wide, tall, top):
        half = [(wide, 77), (wide, tall), (wide - 2, tall + 5), (top, tall + 9.6), (top - 4, tall + 11)]
        return [(x, y, z) for y, z in [(-y, z) for y, z in half[::-1]] + half]
    bridge(mesh, [shape(-84, 15, 78, 9), shape(-82, 16, 79, 10), shape(-40, 17.4, 80.6, 12), shape(34, 19, 82, 13.4), shape(142, 19, 82, 13.4), shape(156, 18, 80, 12), shape(160, 16, 78.4, 10)])
    cover = place('cover', mesh, SHELL)
    cut(cover, slab('tray', [(-68, 71), (142, 71), (142, 82, 2), (-68, 82, 2)], -13, 13, DARK, 0))
    arm = run('arm', [(-3.4, 78, 1), (3.4, 78, 1), (3.4, 81.6, 1), (-3.4, 81.6, 1)], -64, 108, BRIGHT, 0.8, 2)
    pawls = [slab('pawl', [(110, 78.4, 1), (136, 78.4, 1), (136, 81.6, 1), (110, 81.6, 1)], y - 3.4, y + 3.4, BRIGHT, 1, 2) for y in (-8, 0, 8)]
    pin = lathe('pin', [(-12, 1.8), (12, 1.8)], BRIGHT, z=79.6, axis='Y', at=-52, sides=14)
    ribs = [slab('rib', [(-60, 90.4, 1), (140, 91.4, 1), (140, 95.4, 1), (-60, 93.4, 1)], y - 2, y + 2, SHELL, 1.4, 3) for y in (-7, 7)]
    bump = slab('bump', [(48, 90), (132, 90), (126, 98, 4), (56, 98, 4)], -3.4, 3.4, SHELL, 1.6, 3)
    wing = slab('wing', [(62, 76), (152, 76), (152, 84, 3), (62, 84, 3)], 17, 30, SHELL, 1.4, 2)
    latch = slab('latch', [(-82, 88, 3), (-58, 90, 3), (-58, 97, 3), (-80, 97, 3)], -8, 8, DARK, 1.6, 2)
    cut(latch, *[block('line', (x, x + 1.6), (-12, 12), (95.6, 100), DARK, 0) for x in range(-78, -60, 4)])
    hinge = lathe('hinge', [(-20, 3), (-19.4, 4.4), (19.4, 4.4), (20, 3)], DARK, z=76, axis='Y', at=156, sides=20)
    return [cover, arm, *pawls, pin, *ribs, bump, wing, latch, hinge, *[rivet('rivet', x, 80, way, 18.4, 2.1, SHELL, 0.8) for x in (44, 92, 138) for way in (-1, 1)]]


def handle():
    stem = slab('stem', [(140, 45, 3), (160, 45, 3), (160, 57, 3), (140, 57, 3)], -30, -20, DARK, 1.4, 2)
    knob = lathe('knob', [(-48, 4.4), (-47, 6.6), (-42, 7.8), (-36, 6.6), (-30, 7.6), (-28, 7)], BRIGHT, z=51, axis='Y', at=150, sides=26)
    return [stem, knob]


def bolt():
    body = slab('bolt', [(84, 27, 1), (178, 27, 1), (178, 43, 2), (84, 43, 2)], -19.4, 8, BRIGHT, 1.2, 2)
    cut(body, slab('groove', [(120, 33, 1), (166, 33, 1), (166, 37, 1), (120, 37, 1)], -24, -17, DARK, 0))
    return [body]


def trigger():
    return [slab('blade', [(33, 17, 3), (43, 17, 3), (47, 5, 6), (45, -8, 9), (49.6, -19, 2), (46.8, -20.4, 1), (40.6, -9, 8), (41, 3, 6), (34, 11, 4)], -5, 5, DARK, 1.4, 2)]


def drum():
    y, z = DRUM
    body = lathe('drum', [(64, 44), (65, 50), (68, 53), (74, 54), (144, 54), (150, 53), (153, 50), (154, 44)], FIELD, y=y, z=z, sides=64)
    cut(body, slab('mouth', [(76, 30), (150, 30), (150, 90), (76, 90)], 30, 66, DARK, 0))
    made = [body]
    for x in (80, 109, 138):
        made.append(lathe('hoop', [(x - 3, 53.4), (x - 1.8, 55.6), (x + 1.8, 55.6), (x + 3, 53.4)], FIELD, y=y, z=z, sides=64))
    for face, out in ((64, -1), (154, 1)):
        made.append(lathe('boss', [(face - 2 * out, 12), (face + 3 * out, 12), (face + 4 * out, 10.6)][::out], DARK, y=y, z=z, sides=30))
        rim = lathe('rim', sorted([(face - out, 42), (face + 1.6 * out, 42), (face + 2.4 * out, 41)]), FIELD, y=y, z=z, sides=56)
        cut(rim, lathe('hollow', [(face - 9, 37.6), (face + 9, 37.6)], FIELD, y=y, z=z, sides=56))
        made.append(rim)
        for k in range(6):
            angle = math.tau * k / 6 + 0.3
            spoke = block('spoke', sorted((face - out, face + 2 * out)), (13, 38), (-3.4, 3.4), FIELD, 1.2, 2)
            for vert in spoke.data.vertices:
                side, up = vert.co.y, vert.co.z
                vert.co.y = side * math.cos(angle) - up * math.sin(angle) + y * MM
                vert.co.z = side * math.sin(angle) + up * math.cos(angle) + z * MM
            made.append(spoke)
    hang = slab('hang', [(72, 34, 3), (150, 34, 3), (150, 62, 3), (72, 62, 3)], 23, 30, DARK, 1.4, 2)
    strap_ = strap('carry', [(90, z + 53), (92, z + 66, 5), (128, z + 66, 5), (130, z + 53)], 8, 3, DARK, y=y + 12, bevel=1)
    return [*made, hang, strap_]


def belt():
    made = []
    spots = [(-7, 68), (7, 69), (21, 68.6), (34, 63.6), (44, 53), (51, 40), (56, 27)]
    for y, z in spots:
        made += rifle(ROUND, y, z, BRASS, COPPER, 12)
        made.append(lathe('loop', [(ROUND - 24, 6.6), (ROUND + 2, 6.4)], BRIGHT, y=y, z=z, sides=14))
    for (y, z), (far, low) in zip(spots, spots[1:]):
        turn = math.atan2(low - z, far - y)
        for x in (ROUND - 18, ROUND - 6):
            link = block('link', (x - 2.4, x + 2.4), (-5, 5), (4.4, 6.4), BRIGHT, 0.7)
            for vert in link.data.vertices:
                side, up = vert.co.y, vert.co.z
                vert.co.y = side * math.cos(turn) - up * math.sin(turn) + (y + far) / 2 * MM
                vert.co.z = side * math.sin(turn) + up * math.cos(turn) + (z + low) / 2 * MM
            made.append(link)
    return made


made = {
    'body': [*receiver(), *shroud(), *booster(), *lower(), *stock(), *sights(), *bipod()],
    'lid': lid(), 'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': drum(), 'rounds': belt(),
}
marks = {
    'finger': (53 * MM, 0, -7 * MM), 'rightGrip': (-9 * MM, 0, -20 * MM), 'magazine': (109 * MM, 76 * MM, 4 * MM), 'leftGrip': (270 * MM, 0, 25 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (130 * MM, -23 * MM, 35 * MM),
    'sights': (190 * MM, 0, 108 * MM), 'pull': (150 * MM, -59 * MM, 52 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 74 * MM, 'pull': 'R'}
facts = {'held': [20, -52, 134, 60, 109]}
work('mg42', made, paints, marks, notes, {'trigger': (38 * MM, 0, 15 * MM), 'lid': (156 * MM, 0, 76 * MM)}, {'action': 0.8, 'rounds': 0.55, 'bolt': 0.7, 'mag': 0.85}, {'trigger': ('body',), 'bolt': ('body',), 'body': ('trigger', 'lid'), 'mag': ('rounds',)}, facts)
