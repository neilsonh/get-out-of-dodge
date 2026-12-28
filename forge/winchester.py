import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, plain, steel
from shapes import MM, block, cut, lathe, loft, rivet, slab, strap
from smithy import work

BORE = 44
MUZZLE = 464
TUBE = 22

pack.clear()
left = etched('left', [('MODEL 1894', 42, 32, 6.4), ('30-30', 42, 23, 5)], (-20, 4), (92, 50), 1)
frame = steel('frame', (0.086, 0.085, 0.087), bare=(0.42, 0.4, 0.37), rough=0.29, wear=1.2, warm=(0.12, 0.1, 0.09), marks=(left,), ridge=5)
dark = steel('dark', (0.07, 0.069, 0.07), rough=0.3, wear=1.2, warm=(0.09, 0.08, 0.075))
tube = steel('tube', (0.074, 0.073, 0.077), rough=0.24, wear=0.8, warm=(0.09, 0.08, 0.08), soft=0.4)
lever_ = steel('lever', (0.125, 0.12, 0.116), bare=(0.44, 0.42, 0.39), rough=0.3, wear=1.6, warm=(0.17, 0.14, 0.115), ridge=5)
bright = steel('bright', (0.38, 0.375, 0.365), bare=(0.56, 0.55, 0.53), rough=0.25, wear=0.6, warm=(0.27, 0.25, 0.22))
wood = laminate('wood', (0.235, 0.09, 0.034), (0.1, 0.034, 0.013), 13.0)
brass = plain('brass', (0.62, 0.40, 0.13), 0.26, 1.0)
paints = [frame, dark, tube, lever_, bright, wood, brass]
FRAME, DARK, METAL, LEVER, BRIGHT, WOOD, BRASS = (paint.material for paint in paints)


def stock():
    rows = [(-24, 16, 12, 19, 3.2), (-28, 15, 14, 20.4, 3), (-46, 8.6, 15.8, 20, 2.6), (-70, -1, 16.2, 19, 2.3), (-100, -12, 16.4, 19.4, 2.2), (-136, -23, 17, 23.6, 2.2), (-180, -33, 18.4, 32, 2.4), (-230, -42, 20, 43, 2.6), (-290, -51, 21.2, 56, 2.8), (-319, -55, 21.6, 61, 2.9)]
    body = loft('stock', rows, WOOD, 48, 5)
    plate = loft('plate', [(-318, -55, 21.8, 61.2, 2.9), (-322, -55.4, 21.8, 61.2, 2.9), (-324.4, -55.6, 20.2, 59.4, 2.9)], DARK, 48, 1)
    toe = slab('toe', [(-323, 1, 2), (-292, 4.6, 2), (-292, 8, 2), (-323, 7, 3)], -7, 7, DARK, 1, 2)
    screws = [lathe('screw', [(-326, 3), (-325.4, 4.4), (-321, 4.4)], BRIGHT, z=z, sides=20) for z in (-20, -94)]
    tang = slab('tang', [(-90, 9, 3), (-62, 21, 6), (-28, 38), (-28, 44), (-60, 27, 6), (-90, 13.4, 3)], -5.6, 5.6, FRAME, 1.1, 2)
    screw = lathe('screw', [(8, 3.4), (18.6, 3.4), (19.2, 2.4)], BRIGHT, axis='Z', at=-74, sides=20)
    return [body, plate, toe, *screws, tang, screw]


def receiver():
    body = slab('receiver', [(-36, 40, 4), (-31, 22, 4), (-16, 2, 5), (4, -6, 3), (96, -7, 2), (100, -4, 2), (100, 48, 2), (92, 53, 3), (-6, 53, 6), (-26, 47, 6)], -15, 15, FRAME, 3.2, 3)
    cut(body, block('path', (-60, 82), (-8.4, 8.4), (34, 80), DARK, 0), block('slot', (-14, 76), (-4.8, 4.8), (-20, 40), DARK, 0))
    cut(body, slab('gate', [(66, 15, 6), (66, 33, 6), (94, 33, 5), (94, 15, 5)], -18, -13.6, DARK, 0))
    gate = slab('door', [(67, 16, 6), (67, 32, 6), (93, 32, 5), (93, 16, 5)], -15, -13.2, BRIGHT, 0.5, 2)
    cut(gate, slab('dish', [(82, 18, 4), (82, 30, 4), (92, 30, 4), (92, 18, 4)], -18, -14.4, BRIGHT, 0))
    ring = strap('ring', [(4 + math.sin(math.tau * i / 20) * 11, 12.4 + math.cos(math.tau * i / 20) * 11) for i in range(21)], 3, 2.6, BRIGHT, y=18, bevel=0.8)
    stud = lathe('stud', [(14, 5), (17, 5), (18.6, 3.6)], BRIGHT, z=23, axis='Y', at=4, sides=24)
    pins = [rivet('pin', x, z, way, 14.8, r, BRIGHT, 0.9) for way in (-1, 1) for x, z, r in ((-10, 25, 3.2), (56, 4, 3.4), (22, 46, 2.4), (88, 41, 2.4))]
    saddle = [slab('rail', [(-4, 50), (78, 50), (78, 54.6, 2), (-4, 54.6, 2)], *sorted((way * 8.2, way * 11.6)), FRAME, 0.7, 2) for way in (-1, 1)]
    return [body, gate, ring, stud, *pins, *saddle]


def front():
    hand = loft('hand', [(98, 17, 15.6, 17, 3.2), (101, 16.6, 17, 18, 3), (140, 15.6, 18.4, 20, 2.7), (200, 16, 18, 19.6, 2.6), (246, 17.6, 16.6, 18, 2.6), (252, 18, 16, 17.4, 2.6)], WOOD, 44, 5)
    band = loft('band', [(248, 29, 16.4, 29, 2.8), (249.4, 29, 17.8, 30.4, 2.8), (260, 29, 17.4, 29.8, 2.8), (261.4, 29, 15.8, 28.4, 2.8)], FRAME, 44, 1)
    pipe = lathe('barrel', [(98, 12.4), (110, 12.2), (200, 10.8), (MUZZLE - 1.6, 8.9), (MUZZLE, 7.6)], METAL, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(380, 3.9), (MUZZLE - 2, 3.9), (MUZZLE + 1, 5.4)], DARK, z=BORE, sides=24))
    under = lathe('tube', [(98, 8.8), (440, 8.8), (441, 8)], METAL, z=TUBE, sides=36)
    cap = lathe('cap', [(439, 8), (440, 9.4), (446, 9.4), (447, 8.2)], DARK, z=TUBE, sides=36)
    cut(cap, block('slit', (444.6, 450), (-10, 10), (TUBE - 1, TUBE + 1), DARK, 0))
    hoop = loft('hoop', [(406, 33.4, 10.4, 21, 2.6), (407, 33.4, 11.6, 22, 2.6), (416, 33.4, 11.6, 22, 2.6), (417, 33.4, 10.4, 21, 2.6)], FRAME, 40, 1)
    screws = [lathe('screw', [(-w - 0.8, 2.4), (-w, 3.2), (w, 3.2), (w + 0.8, 2.4)], BRIGHT, z=z, axis='Y', at=x, sides=18) for x, z, w in ((411.5, 33, 11.6), (255, 33, 17.6))]
    return [hand, band, pipe, under, cap, hoop, *screws]


def sights():
    base = slab('base', [(150, 52), (222, 52), (222, 57, 2), (214, 58, 6), (186, 58, 10), (160, 66, 3), (150, 66, 1)], -4.6, 4.6, DARK, 0.9, 2)
    leaf = slab('leaf', [(149, 60, 1), (153, 60), (153, 70, 1), (149, 70, 1)], -9, 9, DARK, 0.7, 2)
    cut(leaf, lathe('notch', [(140, 1.9), (160, 1.9)], DARK, z=69.6, sides=16))
    step = slab('step', [(168, 57), (196, 57), (190, 60), (186, 60), (182, 62), (178, 62), (174, 64), (168, 64)], -1.6, 1.6, BRIGHT, 0.3)
    ramp = slab('ramp', [(436, 51), (456, 51), (454, 57, 2), (440, 57, 2)], -4, 4, DARK, 0.9, 2)
    blade = slab('blade', [(441, 56), (453, 56), (450, 68, 2), (445, 70, 2)], -1.1, 1.1, DARK, 0.3)
    bead = lathe('bead', [(442.6, 0.8), (443.4, 1.7), (446, 1.7)], BRASS, z=69, sides=16)
    return [base, leaf, step, ramp, blade, bead]


def lever():
    body = slab('lever', [(75, 0, 2), (75, -10, 2), (70, -15, 4), (48, -17, 6), (34, -21, 6), (-20, -25, 10), (-80, -40, 14), (-104, -62, 11), (-98, -77, 9), (-84, -80, 9), (-24, -62, 10), (4, -47, 8), (54, -45, 11), (77, -22, 6), (82, -8, 3), (82, 0, 2)], -4.6, 4.6, LEVER, 2.4, 3, 7)
    cut(body, slab('bow', [(67, -22, 6), (46, -23.4, 4), (36, -27, 4), (11, -28.6, 4), (9, -38, 5), (52, -39, 8)], -10, 10, LEVER, 0, 1, 7))
    cut(body, slab('loop', [(0, -30, 5), (-22, -32, 6), (-78, -46, 9), (-96, -63, 7), (-90, -72, 6), (-82, -73.4, 6), (-22, -55.6, 7), (0, -42, 5)], -10, 10, LEVER, 0, 1, 7))
    link = slab('link', [(20, -8, 2), (86, -8, 2), (86, -2, 2), (62, 2, 3), (20, 2, 2)], -4.4, 4.4, LEVER, 1, 2)
    return [body, link]


def bolt():
    body = slab('bolt', [(-30, 38, 3), (80, 38, 2), (80, 54, 3), (-30, 54, 4)], -8, 8, BRIGHT, 2, 3)
    cut(body, slab('dish', [(34, 53, 2), (70, 53, 2), (70, 60), (34, 60)], -3, 3, BRIGHT, 0))
    claw = slab('claw', [(30, 52, 1), (80, 52, 1), (80, 56, 1), (30, 55, 1)], -2.6, 2.6, DARK, 0.6)
    pin = lathe('pin', [(-37, 3), (-36, 3.8), (-28, 3.8)], DARK, z=45, sides=20)
    return [body, claw, pin]


def hammer():
    body = slab('hammer', [(-30, 26, 3), (-18, 28, 3), (-19, 44, 3), (-26, 52, 3), (-36, 57, 5), (-50, 62, 2), (-51, 58, 2), (-40, 52, 4), (-35, 44, 5)], -4, 4, LEVER, 1.5, 3)
    spur = slab('spur', [(-51, 57.6, 2), (-38, 52.6, 2), (-35, 56, 2), (-42, 60.4, 2), (-51, 63, 2)], -6, 6, LEVER, 1.3, 3)
    cut(spur, *[slab('line', [(-50 + i * 2.4, 60), (-49 + i * 2.4, 60), (-49 + i * 2.4, 66), (-50 + i * 2.4, 66)], -8, 8, DARK, 0) for i in range(5)])
    return [body, spur]


def trigger():
    return [slab('blade', [(28, -4, 3), (38, -4, 3), (41, -13, 6), (38, -22, 8), (42, -32, 2), (39.6, -33.4, 1), (33, -22, 8), (34, -13, 6), (28, -8, 4)], -3, 3, BRIGHT, 1.2, 2)]


made = {'body': [*stock(), *receiver(), *front(), *sights()], 'action': lever(), 'bolt': bolt(), 'hammer': hammer(), 'trigger': trigger()}
marks = {
    'finger': (33 * MM, 0, -20 * MM), 'rightGrip': (-62 * MM, 0, -20 * MM), 'leftGrip': (178 * MM, 0, -6 * MM), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (44 * MM, 0, 58 * MM), 'sights': (150 * MM, 0, 70 * MM),
}
notes = {'style': 'lever', 'long': True, 'stroke': 62 * MM}
grab = {'at': [-26, -42, -16], 'along': [0.12, -0.12, 1], 'across': [0, 1, 0.12], 'rides': 'action'}
facts = {'poses': {'pull': grab, 'back': grab, 'under': {'at': [48, 0, 60], 'along': [-0.45, 0.2, 0.9], 'across': [0, 1, 0]}, 'pushed': {'at': [36, 20, 78], 'along': [-0.45, 0.2, 0.9], 'across': [0, 1, 0]}}}
work('winchester', made, paints, marks, notes, {'trigger': (34 * MM, 0, -6 * MM), 'action': (72 * MM, 0, -4 * MM), 'hammer': (-24 * MM, 0, 32 * MM)}, {'action': 0.95}, {'trigger': ('body', 'action'), 'body': (), 'action': (), 'hammer': (), 'bolt': ()}, facts)
