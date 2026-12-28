import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from shapes import MM, block, cut, lathe, loft, rivet, run, slab, strap
from smithy import work

BORE = 44
MUZZLE = 523
TUBE = 17

pack.clear()
left = etched('left', [('MODEL 1897', 62, 40, 7), ('12 GAUGE  2 3/4 IN.', 62, 31, 4.4), ('U.S.', 100, 5.6, 5.4), ('E 706215', 24, 6, 4.6)], (-20, 0), (140, 52), 1)
frame = steel('frame', (0.128, 0.13, 0.122), rough=0.46, wear=1.15, warm=(0.125, 0.105, 0.082), marks=(left,))
dark = steel('dark', (0.085, 0.086, 0.084), rough=0.42, wear=1.0)
tube = steel('tube', (0.12, 0.122, 0.116), rough=0.44, wear=0.8, warm=(0.12, 0.1, 0.08), soft=0.4)
shroud = steel('shroud', (0.112, 0.114, 0.108), rough=0.5, wear=1.25, warm=(0.13, 0.105, 0.078))
bright = steel('bright', (0.36, 0.355, 0.345), bare=(0.55, 0.54, 0.52), rough=0.27, wear=0.7, warm=(0.25, 0.23, 0.2))
wood = laminate('wood', (0.27, 0.112, 0.042), (0.125, 0.046, 0.017), 11.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
paints = [frame, dark, tube, shroud, bright, wood, brass]
FRAME, DARK, METAL, SHROUD, BRIGHT, WOOD, BRASS = (paint.material for paint in paints)


def stock():
    rows = [(-22, 13, 12.6, 20, 3.4), (-26, 12, 14.4, 21.4, 3.2), (-44, 7, 16.6, 21, 2.7), (-66, -1, 17, 19.6, 2.4), (-94, -14, 16.8, 19, 2.2), (-120, -24, 17, 21, 2.2), (-150, -29, 17.8, 26, 2.3), (-190, -36, 19, 34, 2.4), (-240, -44, 20.4, 45, 2.6), (-290, -51, 21.4, 56, 2.8), (-321, -55, 21.8, 61, 2.9)]
    body = loft('stock', rows, WOOD, 48, 5)
    plate = loft('plate', [(-320, -55, 22, 61.2, 2.9), (-324, -55.4, 22, 61.2, 2.9), (-326.4, -55.6, 20.4, 59.4, 2.9)], DARK, 48, 1)
    cut(plate, *[block('line', (-328, -325.8), (-24, 24), (z, z + 1.1), DARK, 0) for z in range(-110, 2, 4)])
    screws = [lathe('screw', [(-328, 3), (-327.6, 4.4), (-323, 4.4)], BRIGHT, z=z, sides=20) for z in (-18, -92)]
    loop = strap('loop', [(-272, -96), (-280, -118, 7), (-250, -112, 7), (-258, -92)], 24, 3.6, DARK, bevel=1)
    base = slab('base', [(-292, -107, 3), (-242, -89, 3), (-242, -84), (-292, -101)], -8, 8, DARK, 1, 2)
    tang = slab('tang', [(-88, 6, 3), (-62, 19, 6), (-34, 34), (-34, 40), (-60, 25, 6), (-88, 10, 3)], -6, 6, FRAME, 1.2, 2)
    screw = lathe('screw', [(4, 3.6), (14.4, 3.6), (15, 2.6)], BRIGHT, axis='Z', at=-72, sides=20)
    return [body, plate, *screws, loop, base, tang, screw]


def receiver():
    body = slab('receiver', [(-40, 34, 3), (-34, 14, 7), (-14, -5, 5), (66, -7, 2), (138, -1, 2), (143, 6, 3), (143, 61, 1), (-6, 61, 8), (-26, 52, 8), (-38, 42, 3)], -16.4, 16.4, FRAME, 5, 4)
    cut(body, lathe('tunnel', [(-8, 11.6), (136, 11.6)], DARK, z=BORE, sides=36), block('gap', (-60, -21), (-5.4, 5.4), (20, 80), DARK, 0))
    cut(body, slab('port', [(50, 32, 4), (122, 32, 4), (122, 57, 4), (50, 57, 4)], -26, -8, DARK, 0), slab('mouth', [(52, -20), (134, -20), (134, 3), (52, 3)], -11, 11, DARK, 0))
    cut(body, slab('channel', [(80, 14), (150, 14), (150, 26), (80, 26)], 13.4, 20, DARK, 0), *[block('seam', (-24, 142), sorted((way * 15.9, way * 18)), (27.4, 28.2), DARK, 0) for way in (-1,)])
    lifter = slab('lifter', [(50, 2, 1), (128, 5, 1), (128, 8), (50, 5)], -10.4, 10.4, BRIGHT, 0.8, 2)
    ring = lathe('ring', [(140, 15.6), (141, 17), (152, 17), (153, 15.8)], FRAME, z=BORE, sides=48)
    collar = lathe('collar', [(140, 11), (141, 12.4), (150, 12.4), (151, 11.4)], FRAME, z=TUBE, sides=40)
    pins = [rivet('pin', x, z, way, 16.2, r, BRIGHT, 1.1) for way in (-1, 1) for x, z, r in ((-6, 9, 4.2), (76, 0.6, 3), (124, 10, 3.6))]
    bow = strap('bow', [(-24, -3), (-22, -20, 9), (-6, -36, 11), (22, -36, 11), (40, -24, 9), (46, -6)], 12, 3, FRAME, bevel=1, curve=7)
    release = lathe('release', [(16, 3.4), (19, 3.4), (19.8, 2.6)], BRIGHT, z=17, axis='Y', at=34, sides=20)
    return [body, lifter, ring, collar, *pins, bow, release]


def barrel():
    pipe = lathe('barrel', [(136, 14), (150, 13.4), (190, 12.6), (MUZZLE - 2, 11), (MUZZLE, 10.2)], METAL, z=BORE, sides=48)
    cut(pipe, lathe('bore', [(400, 9.3), (MUZZLE - 2, 9.3), (MUZZLE + 1, 10)], DARK, z=BORE, sides=40))
    under = lathe('tube', [(140, 10.4), (404, 10.4)], METAL, z=TUBE, sides=40)
    cap = lathe('cap', [(402, 10.6), (403, 12), (412, 12), (414, 10), (420, 7)], DARK, z=TUBE, sides=40)
    bead = lathe('bead', [(54, 3), (58, 2.4), (61.6, 2.2), (64.4, 2.2), (66, 1.4), (66.4, 0.5)], BRASS, axis='Z', at=512, sides=20)
    turns = [math.radians(-18 + i * 9) for i in range(25)]
    arc = [(math.cos(turn) * 19.4, BORE + math.sin(turn) * 19.4) for turn in turns] + [(math.cos(turn) * 17.8, BORE + math.sin(turn) * 17.8) for turn in turns[::-1]]
    shield = run('shield', arc, 166, 470, SHROUD, 0.4)
    holes = []
    for i in range(12):
        for k, turn in enumerate((22, 56, 90, 124, 158)):
            if (i + k) % 2 or i in (0, 11) and k == 2:
                continue
            a = math.radians(turn)
            holes.append((184 + i * 24.4, a))
    for x, a in holes:
        y, z = math.cos(a), math.sin(a)
        tool = lathe('hole', [(12, 5.4), (30, 5.4)], SHROUD, axis='Z', at=0, sides=18)
        tool.rotation_euler = (a - math.pi / 2, 0, 0)
        tool.scale = (1.5, 1, 1)
        tool.location = (x * MM, 0, BORE * MM)
        cut(shield, tool)
    bands = []
    for x in (186, 440):
        hoop = [(math.cos(turn) * 21, BORE + math.sin(turn) * 21) for turn in turns] + [(-13, BORE - 13), (-13, BORE - 17), (13, BORE - 17), (13, BORE - 13)]
        band = run('band', hoop, x, x + 9, SHROUD, 0.8, 2)
        cut(band, lathe('hollow', [(x - 4, 19), (x + 14, 19)], SHROUD, z=BORE, sides=48))
        bands += [band, lathe('screw', [(-16, 2.6), (-15.4, 3.4), (15.4, 3.4), (16, 2.6)], BRIGHT, z=BORE - 15, axis='Y', at=x + 4.5, sides=18)]
    lug = slab('lug', [(414, 27), (414, 6, 3), (428, 2, 3), (474, 3, 3), (478, 10, 3), (478, 33), (470, 34)], -7.4, 7.4, DARK, 1.6, 2)
    cut(lug, *[block('rail', (436, 484), sorted((way * 4.6, way * 12)), (9, 14), DARK, 0) for way in (-1, 1)])
    stud = lathe('stud', [(474, 6), (494, 6), (497, 4.4)], DARK, z=8, sides=26)
    loop = strap('loop', [(420, 6), (412, -14, 6), (442, -14, 6), (434, 6)], 24, 3.4, DARK, bevel=1)
    return [pipe, under, cap, bead, shield, *bands, lug, stud, loop]


def action():
    line = [(188, 15), (190, 19), (194, 21.8)]
    for i in range(15):
        x = 200 + i * 5.8
        line += [(x - 1.9, 22), (x - 1.1, 20.2), (x + 1.1, 20.2), (x + 1.9, 22)]
    grip = lathe('grip', [*line, (290, 21.8), (298, 19), (300, 15)], WOOD, z=TUBE, sides=56)
    cut(grip, lathe('hollow', [(180, 11), (310, 11)], DARK, z=TUBE, sides=36))
    sleeve = lathe('sleeve', [(182, 12), (183, 14), (192, 14)], DARK, z=TUBE, sides=40)
    cut(sleeve, lathe('hollow', [(180, 10.8), (200, 10.8)], DARK, z=TUBE, sides=36))
    bar = slab('bar', [(66, 15.4, 1), (188, 15.4, 1), (188, 24.4, 1), (66, 24.4, 1)], 13.8, 17.2, BRIGHT, 0.7, 2)
    bolt = lathe('bolt', [(52, 10.8), (120, 10.8), (121, 10)], BRIGHT, z=BORE, sides=40)
    claw = slab('claw', [(84, 40, 1), (120, 40, 1), (120, 46, 1), (84, 46, 1)], -11.8, -7, DARK, 0.8, 2)
    return [grip, sleeve, bar, bolt, claw]


def hammer():
    body = slab('hammer', [(-32, 24, 3), (-21, 26, 3), (-22, 46, 3), (-28, 53, 4), (-41, 60, 4), (-54, 62, 2), (-55, 58, 2), (-42, 53, 5), (-37, 45, 5)], -4.4, 4.4, DARK, 1.6, 3)
    spur = slab('spur', [(-55, 57.6, 2), (-40, 53.6, 2), (-38, 58, 2), (-46, 61.4, 2), (-55, 62.8, 2)], -6.4, 6.4, DARK, 1.4, 3)
    cut(spur, *[slab('line', [(-54 + i * 2.6, 60), (-53 + i * 2.6, 60), (-53 + i * 2.6, 66), (-54 + i * 2.6, 66)], -8, 8, DARK, 0) for i in range(5)])
    return [body, spur]


def trigger():
    return [slab('blade', [(4, 0, 3), (16, 0, 3), (20, -10, 6), (17, -21, 8), (21, -31, 2), (18.4, -32.4, 1), (12, -21, 8), (13, -10, 6), (5, -5, 4)], -3.6, 3.6, BRIGHT, 1.4, 2)]


made = {'body': [*stock(), *receiver(), *barrel()], 'action': action(), 'hammer': hammer(), 'trigger': trigger()}
marks = {
    'finger': (12 * MM, 0, -17 * MM), 'rightGrip': (-72 * MM, 0, -20 * MM), 'leftGrip': (244 * MM, 0, -8 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (86 * MM, -18 * MM, 48 * MM), 'sights': (-6 * MM, 0, 66.4 * MM),
}
notes = {'style': 'pump', 'long': True, 'stroke': 78 * MM}
work('trench', made, paints, marks, notes, {'trigger': (10 * MM, 0, -2 * MM), 'hammer': (-30 * MM, 0, 30 * MM)}, {'action': 0.95}, {'trigger': ('body',), 'body': ('trigger',), 'action': (), 'hammer': ()})
