import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from rounds import pistol
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 50
MUZZLE = 437

pack.clear()
left = etched('left', [('THOMPSON SUBMACHINE GUN', 128, 55.4, 5), ('CALIBRE .45 M1A1', 128, 48, 5), ('No. 482906', 128, 40.6, 5), ('SAFE', 11, 27.4, 3), ('FIRE', -13, 27.4, 3), ('FULL', 66, 27.4, 3), ('SINGLE', 42, 27.4, 3)], (-40, 20), (184, 66), 1)
right = etched('right', [('AUTO-ORDNANCE CORPORATION', 0, 42.4, 4.2), ('BRIDGEPORT CONNECTICUT', 0, 36.8, 4.2)], (-60, 30), (100, 50), -1)
blued = steel('blued', (0.126, 0.122, 0.114), rough=0.45, wear=1.0, warm=(0.085, 0.078, 0.072), marks=(left, right))
dark = steel('dark', (0.09, 0.088, 0.084), rough=0.42, wear=0.9)
tube = steel('tube', (0.106, 0.104, 0.099), rough=0.42, wear=0.7, soft=0.4)
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.27, wear=0.7, warm=(0.25, 0.23, 0.2))
tin = steel('tin', (0.108, 0.107, 0.106), rough=0.42, wear=1.1, warm=(0.12, 0.11, 0.1))
wood = laminate('wood', (0.21, 0.082, 0.03), (0.105, 0.036, 0.0135), 14)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
copper = plain('copper', (0.55, 0.21, 0.10), 0.3, 1.0)
paints = [blued, dark, tube, bright, tin, wood, brass, copper]
BLUED, DARK, TUBE, BRIGHT, TIN, WOOD, BRASS, COPPER = (paint.material for paint in paints)


def receiver():
    body = run('receiver', [(-15.6, 32), (-15.6, 60, 4), (-11, 66, 4), (11, 66, 4), (15.6, 60, 4), (15.6, 32)], -84, 206, BLUED, 1.2, 2)
    cut(body, lathe('tunnel', [(-72, 11.4), (204, 11.4)], DARK, z=BORE, sides=32))
    cut(body, slab('port', [(63, 43, 3), (121, 43, 3), (121, 61.4, 3), (63, 61.4, 3)], -24, -9, DARK, 0), slab('track', [(-12, 58.6, 2), (80, 58.6, 2), (80, 63, 2), (-12, 63, 2)], -24, -9, DARK, 0))
    cut(body, *[lathe('hollow', [(way * 15.2, 5), (way * 17, 5)] if way > 0 else [(-17, 5), (-15.2, 5)], BLUED, z=BORE, axis='Y', at=x, sides=24) for x in (-66,) for way in (-1, 1)])
    ring = lathe('ring', [(204, 15.4), (206, 16.4), (220, 16.4), (224, 14), (228, 13.6)], BLUED, z=BORE, sides=48)
    cap = slab('cap', [(-88, 34, 2), (-82, 34), (-82, 62), (-88, 60, 3)], -13.6, 13.6, BLUED, 1.2, 2)
    seam = [block('seam', (-84, 118), sorted((way * 14.8, way * 16.4)), (31.6, 33), BLUED, 0.3) for way in (-1, 1)]
    ears = [slab('ear', [(-72, 58), (-44, 58), (-46, 76, 5), (-54, 86, 6), (-62, 86, 6), (-70, 76, 5)], *sorted((way * 9, way * 12)), BLUED, 0.9, 2) for way in (-1, 1)]
    seat = slab('seat', [(-74, 58, 1), (-42, 58, 1), (-42, 69, 1), (-74, 69, 1)], -12, 12, BLUED, 0.9, 2)
    peep = run('peep', [(-7, 67), (7, 67), (7, 82, 5), (4, 88, 3), (-4, 88, 3), (-7, 82, 5)], -59.4, -56.6, BLUED, 0.5, 2)
    cut(peep, lathe('hole', [(-62, 3.4), (-54, 3.4)], DARK, z=82, sides=24))
    rivets = [rivet('rivet', x, 70.4, way, 11.8, 2.4, BRIGHT, 0.9) for x in (-65, -51) for way in (-1, 1)]
    return [body, ring, cap, *seam, *ears, seat, peep, *rivets]


def frame():
    body = slab('frame', [(-82, 33), (-82, 18, 3), (-62, 8, 6), (-38, 4, 3), (74, 4, 2), (78, 0, 2), (80, -4, 1), (118, -4, 2), (120, 33)], -13.6, 13.6, BLUED, 1.4, 2)
    cut(body, block('mouth', (85, 112), (-9.6, 9.6), (-10, 40), DARK, 0), block('slot', (18, 50), (-4.4, 4.4), (-2, 20), DARK, 0))
    lips = [slab('lip', [(80, -5, 2), (118, -5, 2), (118, 0, 2), (80, 0, 2)], *sorted((way * 12.4, way * 15.2)), BLUED, 1, 2) for way in (-1, 1)]
    levers = []
    for x, long in ((2, 20), (54, 18)):
        levers.append(lathe('hub', [(13, 5.6), (16, 5.6), (17, 4.4)], DARK, z=20, axis='Y', at=x, sides=28))
        levers.append(slab('lever', [(x - 3, 16.6, 2.4), (x + long, 17.6, 2), (x + long, 22.4, 2), (x - 3, 23.4, 2.4)], 15.6, 19, DARK, 1, 2))
    catch = slab('catch', [(76, 10, 3), (86, 9, 3), (92, 16, 3), (90, 24, 3), (78, 22, 3)], 13, 17.6, DARK, 1.2, 2)
    cut(catch, *[block('line', (x, x + 1), (16.8, 20), (0, 30), DARK, 0) for x in (79, 81.6, 84.2)])
    pins = [rivet('pin', x, z, way, 13.4, 3.2, BRIGHT, 0.7) for way in (-1, 1) for x, z in ((-70, 25), (-34, 24), (28, 25))]
    bow = strap('bow', [(12, 7), (12, -10, 8), (24, -22, 8), (60, -22, 8), (76, -12, 6), (80, 2)], 12, 3, BLUED, bevel=1, curve=7)
    return [body, *lips, *levers, catch, *pins, bow]


def woods():
    rows = [(5, -10, 13.2, 20, 3), (0, -10.6, 14.2, 20, 2.8), (-14, -14, 15, 18.6, 2.5), (-32, -19.6, 16, 18.4, 2.4), (-52, -26.6, 16.2, 19.6, 2.4), (-70, -33.4, 16.4, 21.6, 2.5), (-84, -38.6, 16.2, 22.4, 2.6), (-89, -40.4, 13.8, 20, 2.6)]
    grip = loft('grip', rows, WOOD, 40, 4, across='Z')
    screws = [lathe('screw', [(-15.8, 4), (-15.2, 5), (15.2, 5), (15.8, 4)], BRIGHT, z=-19, axis='Y', at=-19, sides=24)]
    butt = loft('butt', [(-62, 21, 13, 13, 3.2), (-70, 20, 15.8, 16, 3), (-88, 17, 17, 20, 2.8), (-110, 11.6, 17.2, 21, 2.6), (-150, 1.4, 18.2, 25.6, 2.5), (-210, -14, 19.6, 35, 2.5), (-270, -28, 20.6, 46, 2.7), (-322, -39, 21, 56, 2.9)], WOOD, 48, 5)
    plate = loft('plate', [(-321, -39, 20.6, 55.6, 2.9), (-322, -39.2, 21.4, 56.4, 2.9), (-327, -40, 21.2, 56.4, 2.9), (-330, -40.6, 19.6, 54.6, 2.9)], DARK, 48, 1)
    toe = slab('toe', [(-328, 12, 2), (-300, 14.6, 2), (-300, 18.4, 2), (-328, 18, 4)], -8, 8, DARK, 1.2, 2)
    bolts = [lathe('bolt', [(-18.2, 4.4), (-17.4, 5.6), (17.4, 5.6), (18.2, 4.4)], BRIGHT, z=13, axis='Y', at=-100, sides=28), *[lathe('screw', [(-331, 3), (-330.4, 4.4), (-326, 4.4)], BRIGHT, z=z, sides=20) for z in (-4, -76)]]
    fore = loft('fore', [(124, 24, 13, 13, 3), (127, 24, 15.6, 15.6, 3), (150, 23, 18, 17.4, 2.7), (180, 22, 19.6, 18.6, 2.5), (232, 21.8, 19.6, 18.8, 2.5), (290, 25, 18, 16.6, 2.5), (312, 27.4, 16, 14.4, 2.5), (318, 28.6, 12, 11, 2.5)], WOOD, 44, 5)
    cut(fore, *[lathe('groove', [(166, 1), (178, 6), (284, 6), (296, 1)], WOOD, y=way * 23.4, z=22, sides=20) for way in (-1, 1)])
    loops = [strap('loop', [(x - 10, z + 14), (x - 14, z, 6), (x + 14, z, 6), (x + 10, z + 14)], 4, 3.4, DARK, y=y, bevel=1) for x, z, y in ((272, -4, 0), (-286, -92, 0))]
    feet = [slab('foot', [(260, 6, 3), (284, 7, 3), (284, 13), (260, 13)], -7, 7, DARK, 1, 2), slab('foot', [(-300, -82, 1), (-272, -74, 1), (-272, -78, 2), (-300, -86, 2)], -8, 8, DARK, 1, 2)]
    return [grip, *screws, butt, plate, toe, *bolts, fore, *loops, *feet]


def barrel():
    pipe = lathe('barrel', [(222, 11.6), (250, 11.2), (330, 9.6), (MUZZLE - 2, 8.6), (MUZZLE, 7.4)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(380, 5.7), (MUZZLE - 2, 5.7), (MUZZLE + 1, 7)], DARK, z=BORE, sides=28))
    collar = lathe('collar', [(411, 10.2), (412, 11.4), (430, 11.4), (431, 10.2)], BLUED, z=BORE, sides=40)
    ramp = slab('ramp', [(410, 59), (431, 59), (429, 66, 2), (414, 66, 2)], -5, 5, BLUED, 1, 2)
    blade = slab('blade', [(415, 65), (428, 65), (424, 82, 1.4), (420, 82, 1.4)], -1.2, 1.2, DARK, 0.3)
    return [pipe, collar, ramp, blade]


def bolt():
    body = lathe('bolt', [(52, 10.6), (117, 10.6), (118, 9.6)], BRIGHT, z=BORE, sides=40)
    cut(body, *[block('line', (x, x + 1.4), (-14, -9.8), (42, 58), DARK, 0) for x in (100, 104, 108)])
    claw = slab('claw', [(84, 48, 1), (117, 48, 1), (117, 53, 1), (84, 53, 1)], -11.4, -7, DARK, 0.7)
    stem = lathe('stem', [(-33, 4.4), (-10, 4.4)], BRIGHT, z=60.8, axis='Y', at=72, sides=28)
    knob = lathe('knob', [(-44, 4.6), (-43, 6), (-32, 6), (-31, 5)], BRIGHT, z=60.8, axis='Y', at=72, sides=36)
    return [body, claw, stem, knob]


def trigger():
    return [slab('blade', [(28, 10, 3), (42, 10, 3), (45, 0, 6), (42, -9, 8), (46, -17, 2), (43.4, -18, 1), (37, -9, 8), (38, 0, 6), (30, 5, 4)], -3.8, 3.8, DARK, 1.4, 2)]


def magazine():
    body = slab('magbody', [(86, 24), (86, -160), (111, -160), (111, 24)], -9.4, 9.4, TIN, 1.8, 3)
    cut(body, block('mouth', (89, 108), (-6.6, 6.6), (14, 30), DARK, 0))
    spine = slab('spine', [(80.6, 10), (80.6, -156), (87, -156), (87, 10)], -4.6, 4.6, TIN, 1, 2)
    cut(body, *[lathe('hole', [(4, 1.9), (14, 1.9)], DARK, z=z, axis='Y', at=99, sides=16) for z in (-34, -58, -82, -106, -130)])
    cut(body, *[slab('groove', [(92, -20, 2), (94.6, -20, 2), (94.6, -150, 2), (92, -150, 2)], *sorted((way * 8.8, way * 12)), TIN, 0) for way in (-1, 1)])
    floor = slab('floor', [(79, -159, 1), (113, -159, 1), (113, -163, 1), (79, -163, 1)], -11, 11, TIN, 0.9, 2)
    return [body, spine, floor]


made = {'body': [*receiver(), *frame(), *woods(), *barrel()], 'action': bolt(), 'trigger': trigger(), 'mag': magazine(), 'rounds': [*pistol(98, 3, 25, BRASS, COPPER), *pistol(98, -3, 18, BRASS, COPPER)]}
marks = {
    'finger': (40 * MM, 0, -5 * MM), 'rightGrip': (-14 * MM, 0, -20 * MM), 'magazine': (98 * MM, 0, 0), 'leftGrip': (226 * MM, 0, 14 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (92 * MM, -18 * MM, 52 * MM), 'sights': (-58 * MM, 0, 82 * MM), 'pull': (72 * MM, -52 * MM, 61 * MM),
}
notes = {'style': 'gas', 'long': True, 'stroke': 56 * MM, 'pull': 'R'}
work('thompson', made, paints, marks, notes, {'trigger': (36 * MM, 0, 10 * MM)}, {'rounds': 0.6, 'action': 0.8}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'mag': (), 'rounds': ('mag',)})
