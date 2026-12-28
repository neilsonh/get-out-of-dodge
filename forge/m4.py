import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import enamel, etched, plain, polymer, steel
from rounds import light
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 46
MUZZLE = 516
DOT = 106

pack.clear()
left = etched('left', [('M4A1 CARBINE', 104, 22, 4.4), ('CAL. 5.56 MM', 104, 15.6, 3.6), ('W 218407', 104, 9.4, 3.8), ('SAFE', 26, 31.6, 2.8), ('SEMI', 3, 34.4, 2.8), ('AUTO', -20, 31.6, 2.8)], (-30, 0), (140, 40), 1)
shell = enamel('shell', (0.05, 0.051, 0.053), rough=0.5, wear=1.2, marks=(left,))
dark = steel('dark', (0.075, 0.078, 0.086), rough=0.38, wear=1.0)
tube = steel('tube', (0.095, 0.098, 0.106), rough=0.42, wear=0.8, soft=0.4)
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.27, wear=0.6, warm=(0.25, 0.23, 0.2))
tin = steel('tin', (0.19, 0.195, 0.2), rough=0.46, wear=1.0, warm=(0.16, 0.155, 0.145))
earth = polymer('earth', (0.155, 0.105, 0.06), rough=0.6, grain=1.1, wear=0.9)
rubber = polymer('rubber', (0.02, 0.019, 0.018), rough=0.76, grain=0.6, wear=0.4)
matte = polymer('matte', (0.009, 0.009, 0.01), rough=0.8, grain=0.4, wear=0.1)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [shell, dark, tube, bright, tin, earth, rubber, matte, brass, copper]
SHELL, DARK, TUBE, BRIGHT, TIN, EARTH, RUBBER, MATTE, BRASS, COPPER = (paint.material for paint in paints)


def rail(start, end, foot, turn=0, tone=SHELL):
    def spun(line):
        way = [(1, 0, 0, 1), (0, -1, 1, 0), (0, 1, -1, 0), (-1, 0, 0, -1)][turn]
        return [(y * way[0] + z * way[1], BORE + y * way[2] + z * way[3], *rest) for y, z, *rest in line]
    base = run('rail', spun([(-7.6, foot - 3), (-7.6, foot + 1), (-9, foot + 2.4), (9, foot + 2.4), (7.6, foot + 1), (7.6, foot - 3)]), start, end, tone, 0.3)
    teeth = [run('tooth', spun([(-8.4, foot + 1.8), (-10.6, foot + 4), (-10.6, foot + 5.2), (-8.8, foot + 7), (8.8, foot + 7), (10.6, foot + 5.2), (10.6, foot + 4), (8.4, foot + 1.8)]), x, x + 4.8, tone, 0.35) for x in range(start, end - 4, 10)]
    return [base, *teeth]


def lower():
    body = slab('lower', [(-66, 40), (-66, 31, 5), (-52, 20, 6), (-30, 10, 5), (72, 10, 2), (72, 40)], -11.2, 11.2, SHELL, 1.4, 2)
    cut(body, block('slot', (22, 46), (-4.2, 4.2), (0, 20), DARK, 0))
    well = slab('well', [(68, 40), (69, -6, 2), (74, -13, 3), (128, -10, 3), (133, -2, 4), (135, 22, 5), (148, 31, 2), (148, 40)], -13, 13, SHELL, 2, 3)
    cut(well, block('mouth', (79, 127), (-10, 10), (-20, 24), DARK, 0))
    cut(well, *[slab('panel', [(76, 27, 3), (77, -4, 3), (127, -1.6, 3), (128, 27, 3)], *sorted((way * 12.3, way * 15)), SHELL, 0) for way in (-1, 1)])
    ribs = [block('rib', (133, 136.2), (y - 0.9, y + 0.9), (0, 21), SHELL, 0.5) for y in (-8, -4, 0, 4, 8)]
    pins = [rivet('pin', x, z, way, 11, 3, DARK, 0.9) for way in (-1, 1) for x, z in ((34, 18), (58, 25))]
    pins += [rivet('push', x, z, way, 12.2, 4.4, DARK, 1.6) for way in (-1, 1) for x, z in ((-52, 34), (142, 34))]
    hub = lathe('hub', [(11, 5.4), (14, 5.4), (14.8, 4.4)], DARK, z=27, axis='Y', at=4, sides=24)
    lever = slab('lever', [(2, 23, 3), (22, 26.6, 2), (22, 30.4, 2), (4, 31, 3), (0, 27, 3)], 13.4, 17.4, DARK, 1, 2)
    release = lathe('release', [(-17, 4), (-16.4, 5.2), (-10, 5.2)], DARK, z=21, axis='Y', at=70, sides=24)
    cut(release, *[block('line', (62, 78), (-18, -16.2), (z, z + 0.9), DARK, 0) for z in (18.4, 20.6, 22.8)])
    fence = strap('fence', [(60, 28), (60, 14, 5), (80, 14, 5), (80, 28)], 4, 2.4, SHELL, y=-13, bevel=0.6)
    catch = slab('catch', [(66, 18, 3), (76, 18, 3), (75, 33, 1), (79, 36, 2), (78, 43, 3), (67, 43, 3), (66, 34, 2)], 11, 16, DARK, 1.2, 2)
    cut(catch, *[block('line', (64, 82), (15.2, 18), (z, z + 1), DARK, 0) for z in (37, 39.2, 41.4)])
    bow = strap('bow', [(-2, 12), (8, -13, 9), (24, -18, 7), (62, -14, 7), (72, -4)], 11, 2.6, SHELL, bevel=0.8, curve=6)
    return [body, well, *ribs, *pins, hub, lever, release, fence, catch, bow]


def upper():
    body = run('upper', [(-12.4, 38), (-12.4, 56, 5), (-9, 67, 3), (9, 67, 3), (12.4, 56, 5), (12.4, 38)], -64, 151, SHELL, 1, 2)
    cut(body, lathe('tunnel', [(-70, 10.2), (138, 10.2)], DARK, z=BORE + 2, sides=32), slab('port', [(62, 41.6, 2), (116, 41.6, 2), (116, 56, 2), (62, 56, 2)], -20, -6, DARK, 0))
    cut(body, block('handleway', (-70, -30), (-7, 7), (58, 64), DARK, 0))
    lip = slab('lip', [(56, 41, 2), (120, 41, 2), (120, 38.6, 1), (56, 38.6, 1)], -14.6, -12, SHELL, 0.5)
    door = slab('door', [(62, 27.4, 1.6), (116, 27.4, 1.6), (116, 40, 1), (62, 40, 1)], -15.6, -14, DARK, 0.5)
    hinge = lathe('hinge', [(54, 1.7), (122, 1.7)], BRIGHT, y=-14.4, z=39.8, sides=12)
    shield = slab('shield', [(44, 40, 2), (58, 46, 2), (59, 55, 2), (46, 60, 4)], -18, -11, SHELL, 2, 2)
    assist = lathe('assist', [(-6, 6), (-5, 7.2), (0, 7.2), (0.4, 4.6), (6, 4.6)], DARK, y=-12, z=52, sides=28)
    housing = lathe('housing', [(4, 6), (6, 8), (34, 8), (40, 5)], SHELL, y=-12, z=52, sides=28)
    seam = [block('seam', (-60, 150), sorted((way * 12, way * 12.9)), (43, 43.8), SHELL, 0.2) for way in (-1, 1)]
    rear = [block('rear', (-58, -30), (-9.6, 9.6), (72, 78), DARK, 1.2, 2), slab('leaf', [(-56, 77), (-34, 77), (-34, 81, 2), (-50, 81, 2)], -6.4, 6.4, DARK, 0.8, 2), lathe('knob', [(-13, 4.6), (-9, 4.6)], DARK, z=76, axis='Y', at=-50, sides=20)]
    return [body, *rail(-60, 146, 20.6), lip, door, hinge, shield, assist, housing, *seam, *rear]


def stock():
    pipe = lathe('buffer', [(-262, 13), (-260, 14.6), (-62, 14.6)], TUBE, z=BORE + 2, sides=44)
    plate = slab('endplate', [(-68, 26, 4), (-63, 26, 2), (-63, 66, 2), (-68, 66, 4)], -15, 15, DARK, 1, 2)
    nut = lathe('nut', [(-80, 16), (-79, 17.4), (-69, 17.4), (-68, 16.4)], DARK, z=BORE + 2, sides=40)
    cut(nut, *[block('notch', (-82, -76), (math.cos(turn) * 17 - 2, math.cos(turn) * 17 + 2), (BORE + 2 + math.sin(turn) * 17 - 2, BORE + 2 + math.sin(turn) * 17 + 2), DARK, 0) for turn in (0.6, 1.57, 2.54, 3.7, 4.71, 5.72)])
    sleeve = loft('sleeve', [(-312, 47, 19, 20, 3), (-300, 47, 19.6, 20.6, 3), (-200, 47, 19, 20, 2.8), (-166, 47, 18, 19, 2.6), (-160, 47, 16.6, 17.4, 2.6)], EARTH, 40, 3)
    web = slab('web', [(-312, 40), (-312, -44, 8), (-296, -46, 8), (-284, -36, 8), (-262, 4, 18), (-216, 18, 12), (-186, 20, 6), (-178, 40)], -15, 15, EARTH, 4, 3)
    cut(web, slab('sling', [(-282, 10, 4), (-262, 16, 4), (-262, 24, 3), (-282, 24, 3)], -30, 30, EARTH, 0))
    ribs = [slab('rib', [(-308, z, 1), (-290, z, 1), (-290, z + 3.4, 1), (-308, z + 3.4, 1)], *sorted((way * 14, way * 16.6)), EARTH, 0.8, 2) for z in range(-34, 18, 9) for way in (-1, 1)]
    lever = slab('lever', [(-236, 16, 3), (-184, 18, 3), (-180, 24, 3), (-236, 24, 2)], -9, 9, RUBBER, 1.6, 2)
    pad = loft('pad', [(-311, 10, 18.6, 57, 3.6), (-313, 10, 19.6, 58, 3.6), (-321, 10, 19.4, 57.4, 3.6), (-324, 10, 17, 55, 3.6)], RUBBER, 44, 2)
    cut(pad, *[block('line', (-327, -322.6), (-24, 24), (z, z + 2), RUBBER, 0) for z in range(-40, 62, 8)])
    return [pipe, plate, nut, sleeve, web, *ribs, lever, pad]


def grip():
    rows = [(13, -7, 11.6, 21, 3.4), (3, -9, 12.8, 19.4, 2.8), (-9, -13, 13.6, 18.8, 2.6), (-22, -18, 14, 19, 2.6), (-32, -20.6, 15, 21.4, 2.6), (-40, -25, 14.2, 19.6, 2.6), (-60, -33, 14.6, 20.4, 2.6), (-78, -40.4, 15, 22, 2.8), (-87, -44, 14.6, 22, 3), (-90, -45.2, 12.6, 20, 3)]
    body = loft('grip', rows, EARTH, 36, 4, across='Z')
    cut(body, *[slab('line', [(-70 - i * 2.2, -16 - i * 7), (-46 - i * 2.2, -16 - i * 7), (-46 - i * 2.2, -14.4 - i * 7), (-70 - i * 2.2, -14.4 - i * 7)], -6, 6, EARTH, 0) for i in range(9)])
    return [body]


def front():
    ring = lathe('delta', [(146, 20), (148, 22.6), (154, 23.4), (160, 21)], DARK, z=BORE, sides=48)
    core = run('core', [(-19, BORE - 8, 1), (-19, BORE + 8, 1), (-8, BORE + 19, 1), (8, BORE + 19, 1), (19, BORE + 8, 1), (19, BORE - 8, 1), (8, BORE - 19, 1), (-8, BORE - 19, 1)], 156, 326, SHELL, 0.8)
    cut(core, *[slab('vent', [(x, BORE + 12.2, 2.4), (x + 14, BORE + 12.2, 2.4), (x + 14, BORE + 16.6, 2.4), (x, BORE + 16.6, 2.4)], *sorted((way * 8, way * 24)), MATTE, 0) for x in range(168, 312, 22) for way in (-1, 1)])
    rails = [*rail(160, 326, 20.6), *[item for turn in (1, 2) for item in rail(298, 326, 18.6, turn)], *rail(298, 326, 18.6, 3)]
    covers = []
    for way in (-1, 1):
        cover = slab('cover', [(162, 35, 3), (294, 35, 3), (294, 57, 3), (162, 57, 3)], *sorted((way * 17.6, way * 25.4)), EARTH, 2, 3)
        cut(cover, *[block('line', (x, x + 2), sorted((way * 24.6, way * 28)), (39, 53), EARTH, 0) for x in range(170, 290, 8)])
        covers.append(cover)
    under = run('under', [(-10.6, BORE - 17.6, 1), (-11, BORE - 24, 3), (-7, BORE - 27, 3), (7, BORE - 27, 3), (11, BORE - 24, 3), (10.6, BORE - 17.6, 1)], 162, 294, EARTH, 1.4, 2)
    cut(under, *[block('line', (x, x + 2), (-7, 7), (0, 20), EARTH, 0) for x in range(170, 290, 8)])
    pipe = lathe('barrel', [(150, 10), (358, 9.6), (359, 9), (390, 9), (391, 7.4), (416, 7.4), (417, 9), (474, 8.4)], TUBE, z=BORE, sides=40)
    washer = lathe('washer', [(471, 9.6), (475, 9.6)], BRIGHT, z=BORE, sides=30)
    cage = lathe('cage', [(474, 10), (475, 11), (512, 11), (MUZZLE, 9.6)], DARK, z=BORE, sides=44)
    cut(cage, lathe('bore', [(484, 7), (512, 7), (520, 8)], DARK, z=BORE, sides=28))
    for turn in (0, 1.05, 2.09, 3.14, 1.57):
        y, z = math.cos(turn) * 9, math.sin(turn) * 9
        cut(cage, lathe('slot', [(486, 0.6), (488, 1.7), (507, 1.7), (509, 0.6)], DARK, y=y, z=BORE + z, sides=12))
    base = slab('sightbase', [(326, 34), (358, 34), (357, 56, 3), (350, 66), (346, 88, 2), (337, 88, 2), (331, 60, 3)], -6, 6, DARK, 1.4, 2)
    cut(base, slab('window', [(337, 62, 2), (348, 62, 2), (344.6, 80, 2), (339.6, 80, 2)], -12, 12, DARK, 0))
    bands = [lathe('band', [(x, 10.6), (x + 1, 11.8), (x + 8, 11.8), (x + 9, 10.6)], DARK, z=BORE, sides=36) for x in (327, 348)]
    ears = [slab('ear', [(335, 85), (349, 85), (347, 97, 3), (337, 97, 3)], *sorted((way * 4.6, way * 7)), DARK, 0.7, 2) for way in (-1, 1)]
    post = lathe('post', [(84, 3), (87, 3), (87.4, 1), (95, 1)], DARK, axis='Z', at=342, sides=14)
    lug = slab('lug', [(362, 37), (386, 37), (386, 27, 2), (362, 27, 2)], -4.6, 4.6, DARK, 1, 2)
    loop = strap('loop', [(330, 30), (326, 14, 6), (350, 14, 6), (344, 30)], 4, 3, DARK, bevel=0.9)
    return [ring, core, *rails, *covers, under, pipe, washer, cage, base, *bands, *ears, post, lug, loop]


def optic():
    seat = slab('seat', [(16, 72), (66, 72), (66, 77, 1), (58, 90, 4), (24, 90, 4), (16, 77, 1)], -9, 9, DARK, 1.4, 2)
    jaws = [slab('jaw', [(18, 67, 1), (64, 67, 1), (64, 77, 1), (18, 77, 1)], *sorted((way * 9, way * 13)), DARK, 1.2, 2) for way in (-1, 1)]
    bolts = [lathe('bolt', [(way * 12, 5), (way * 17, 5), (way * 18, 4)], DARK, z=72, axis='Y', at=x, sides=6) for x in (28, 54) for way in (-1,)]
    pipe = lathe('tube', [(6, 20.4), (7, 22.4), (15, 22.4), (16, 21), (30, 21), (66, 21), (67, 22.4), (77, 22.4), (78, 20.4)], SHELL, z=DOT, sides=56)
    cut(pipe, lathe('hollow', [(0, 19), (12, 18.2), (72, 18.2), (84, 19)], MATTE, z=DOT, sides=48))
    bands = [lathe('clamp', [(x, 21), (x + 0.8, 23), (x + 11, 23), (x + 11.8, 21)], DARK, z=DOT, sides=48) for x in (35,)]
    cut(bands[0], lathe('hollow', [(20, 20.6), (60, 20.6)], DARK, z=DOT, sides=48))
    top = lathe('turret', [(DOT + 19, 7.4), (DOT + 27, 7.4), (DOT + 28, 8.4), (DOT + 33, 8.4), (DOT + 34, 7.2)], DARK, axis='Z', at=56, sides=30)
    side = lathe('windage', [(-34, 7.2), (-33, 8.4), (-28, 8.4), (-27, 7.4), (-19, 7.4)], DARK, z=DOT, axis='Y', at=56, sides=30)
    dial = lathe('dial', [(18, 9), (28, 9), (29, 10), (36, 10), (37, 8.6)], DARK, z=DOT, axis='Y', at=26, sides=12)
    return [seat, *jaws, *bolts, pipe, *bands, top, side, dial]


def handle():
    bar = slab('bar', [(-68, 59, 1), (-30, 59, 1), (-30, 63, 1), (-68, 63, 1)], -6, 6, DARK, 0.6)
    tee = slab('tee', [(-78, 57, 2), (-65, 57, 1), (-65, 65, 1), (-78, 65, 2)], -17.6, 17.6, DARK, 1.4, 2)
    latch = slab('latch', [(-80, 58, 2), (-62, 58, 2), (-62, 64, 2), (-80, 64, 2)], 13, 22, DARK, 1.2, 2)
    cut(latch, *[block('line', (x, x + 1), (20.8, 24), (50, 70), DARK, 0) for x in (-77, -74, -71, -68)])
    return [bar, tee, latch]


def bolt():
    body = lathe('carrier', [(58, 9.6), (104, 9.6), (105, 8), (110, 8), (111, 9.2), (124, 9.2)], BRIGHT, z=BORE + 2, sides=36)
    cut(body, *[block('groove', (x, x + 1.6), (-14, -8.8), (36, 60), DARK, 0) for x in (66, 70, 74, 78)])
    claw = slab('claw', [(100, 46, 1), (122, 46, 1), (122, 51, 1), (100, 51, 1)], -10.6, -6, DARK, 0.6)
    return [body, claw]


def trigger():
    return [slab('blade', [(28, 14, 3), (38, 14, 3), (42, 4, 6), (39.6, -6, 8), (43, -13, 2), (40.4, -14, 1), (34.6, -6, 8), (35, 4, 6), (29, 9, 4)], -3.6, 3.6, DARK, 1.4, 2)]


def magazine():
    body = slab('magbody', [(81, 20), (81, -40), (83.4, -72), (88, -104), (95, -138), (98.6, -152), (144, -142), (140.6, -130), (133, -98), (127.6, -66), (125, -36), (125, 20)], -10.6, 10.6, TIN, 1.8, 3)
    cut(body, block('mouth', (84, 122), (-7, 7), (12, 30), DARK, 0))
    ribs = [slab('rib', [(x, -16), (x + 0.6, -42), (x + 3, -72), (x + 7.6, -104), (x + 14, -134), (x + 18, -133), (x + 11.6, -103), (x + 7, -71.4), (x + 4.6, -41.6), (x + 4, -16)], *sorted((way * 10, way * 11.8)), TIN, 0.7, 2) for x in (89, 102, 115) for way in (-1, 1)]
    floor = slab('floor', [(96.4, -149), (146.6, -138), (145.4, -132, 1), (95.2, -143, 1)], -12, 12, TIN, 1.2, 2)
    return [body, *ribs, floor]


made = {'body': [*lower(), *upper(), *stock(), *grip(), *front(), *optic()], 'action': handle(), 'bolt': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*light(103, -3.4, 21, BRASS, COPPER), *light(103, 3, 17, BRASS, COPPER)]}
marks = {
    'finger': (38 * MM, 0, -4 * MM), 'rightGrip': (-14 * MM, 0, -17 * MM), 'magazine': (103 * MM, 0, 0), 'leftGrip': (232 * MM, 0, 20 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (90 * MM, -17 * MM, 50 * MM), 'sights': (40 * MM, 0, DOT * MM), 'pull': (-72 * MM, 0, 84 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 52 * MM, 'pull': 'over'}
facts = {'dot': [DOT, 9, 75, 18.4]}
work('m4', made, paints, marks, notes, {'trigger': (34 * MM, 0, 18 * MM)}, {'rounds': 0.6, 'action': 0.8, 'bolt': 0.7}, {'trigger': ('body',), 'body': ('trigger',), 'action': ('body',), 'bolt': (), 'mag': (), 'rounds': ('mag',)}, facts)
