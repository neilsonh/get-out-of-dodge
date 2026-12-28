import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from paint import etched, laminate, steel
from shapes import MM, block, cut, lathe, loft, run, slab, strap
from smithy import work

BORE = 46
MUZZLE = 790

pack.clear()
side = etched('side', [('Mod. 98', 44, 41.4, 5.4), ('4176', 128, 40, 5), ('a', 128, 34, 4)], (10, 30), (150, 50), 1, 20)
over = etched('over', [('42', 0, 128, 7), ('1941', 0, 112, 6.4)], (-14, 104), (14, 140), 0, 20)
blued = steel('blued', (0.062, 0.067, 0.079), rough=0.3, wear=1.0, warm=(0.075, 0.066, 0.064), marks=(side, over))
dark = steel('dark', (0.053, 0.056, 0.065), rough=0.34, wear=0.9)
tube = steel('tube', (0.06, 0.065, 0.076), rough=0.28, wear=0.7, soft=0.4)
bright = steel('bright', (0.4, 0.395, 0.385), bare=(0.58, 0.57, 0.55), rough=0.24, wear=0.6, warm=(0.27, 0.25, 0.22))
cup = steel('cup', (0.2, 0.2, 0.2), rough=0.4, wear=1.0, warm=(0.15, 0.13, 0.11))
wood = laminate('wood', (0.205, 0.086, 0.034), (0.084, 0.031, 0.0125), 1.7)
paints = [blued, dark, tube, bright, cup, wood]
BLUED, DARK, TUBE, BRIGHT, CUP, WOOD = (paint.material for paint in paints)


def stock():
    rows = [(640, 30, 13.6, 13.4, 2.8), (630, 29.4, 15.4, 15.6, 2.8), (500, 27, 17.2, 18, 2.8), (300, 22.4, 19.4, 20.6, 2.8), (150, 15.6, 21.8, 23, 3), (70, 11.6, 22.4, 24.4, 3.2), (0, 9.6, 21.8, 25.4, 3), (-34, 5, 20.6, 26, 2.7), (-64, -4, 19, 26, 2.4), (-90, -16, 17.8, 25.4, 2.2), (-114, -27.4, 17.6, 27, 2.2), (-128, -31, 17.4, 25.6, 2.2), (-150, -32.4, 17.8, 27, 2.3), (-180, -35.4, 19, 32.6, 2.4), (-214, -39.8, 20, 40, 2.5), (-262, -45.6, 21, 50, 2.7), (-306, -52, 21.4, 58.4, 2.9)]
    body = loft('stock', rows, WOOD, 48, 5)
    cut(body, block('well', (-4, 98), (-10.4, 10.4), (-6, 70), DARK, 0))
    cut(body, *[lathe('groove', [(178, 1), (196, 8.4), (420, 8.4), (438, 1)], WOOD, y=way * 26.6, z=27, sides=24) for way in (-1, 1)])
    cut(body, lathe('scoop', [(-2, 13), (40, 13)], WOOD, y=-31, axis='Z', at=-35, sides=28))
    cut(body, slab('slot', [(-206, -64, 3), (-194, -61, 3), (-194, -20, 3), (-206, -22, 3)], -40, 40, WOOD, 0))
    plate = loft('cup', [(-300, -51.2, 21.6, 57.8, 2.9), (-301, -51.4, 22.6, 58.8, 2.9), (-314, -53, 22.4, 59.4, 2.9), (-318, -53.4, 20.6, 57.6, 2.9)], CUP, 48, 1)
    disc = lathe('disc', [(-21.2, 7.4), (-20.8, 9), (20.8, 9), (21.2, 7.4)], CUP, z=-46, axis='Y', at=-246, sides=36)
    cut(disc, lathe('hole', [(-30, 4.6), (30, 4.6)], DARK, z=-46, axis='Y', at=-246, sides=24))
    screws = [lathe('screw', [(-319, 3), (-318.4, 4.6), (-314, 4.6)], BRIGHT, z=z, sides=20) for z in (-12, -92)]
    return [body, plate, disc, *screws]


def receiver():
    ring = lathe('ring', [(96, 16.8), (97, 17.8), (152, 17.8), (153.4, 16.6)], BLUED, z=BORE, sides=56)
    cut(ring, lathe('tunnel', [(90, 9.4), (126, 9.4)], DARK, z=BORE, sides=32), slab('ramp', [(90, 26), (116, 30), (104, 42), (90, 42)], -8, 8, DARK, 0))
    bridge = lathe('bridge', [(-58, 14), (-56, 16.4), (-7, 16.4), (-6, 15.4)], BLUED, z=BORE, sides=56)
    cut(bridge, lathe('tunnel', [(-70, 9.4), (0, 9.4)], DARK, z=BORE, sides=32), block('path', (-70, 10), (-30, -3), (44, 80), DARK, 0))
    left = slab('left', [(-8, 24), (100, 24), (100, 52, 1), (34, 52, 2), (28, 44, 5), (4, 44, 5), (-8, 50, 1)], 10.6, 16.8, BLUED, 1.2, 2)
    right = slab('right', [(-10, 24), (100, 24), (100, 41, 1), (-10, 41, 1)], -16.8, -10.6, BLUED, 1.2, 2)
    guide = slab('guide', [(-20, 56), (-6, 56), (-6, 68, 2), (-16, 68, 3)], -2.4, 11, BLUED, 1, 2)
    cut(guide, block('slot', (-10, 0), (2, 9), (59, 72), DARK, 0))
    release = slab('release', [(-48, 38, 3), (-12, 40, 3), (-12, 50, 3), (-48, 52, 3)], 15.6, 20.4, BLUED, 1.2, 2)
    cut(release, *[block('line', (x, x + 1), (19.6, 22), (30, 60), DARK, 0) for x in (-45, -42, -39)])
    pin = lathe('pin', [(38, 3), (53, 3)], DARK, y=18, axis='Z', at=-15, sides=16)
    tang = slab('tang', [(-100, 4), (-50, 24), (-50, 37, 2), (-74, 23, 5), (-100, 9.4, 3)], -7.4, 7.4, BLUED, 1.2, 2)
    screw = lathe('screw', [(8, 5.6), (17.4, 5.6), (18.2, 4.4)], BRIGHT, axis='Z', at=-84, sides=24)
    follower = slab('follower', [(0, 30), (94, 30), (94, 33.4, 1), (0, 33.4, 1)], -9.6, 9.6, BRIGHT, 0.8)
    return [ring, bridge, left, right, guide, release, pin, tang, screw, follower]


def guard():
    bow = strap('bow', [(-34, -16), (-26, -30, 8), (-8, -41, 12), (18, -42, 12), (33, -31, 9), (37, -15)], 12.4, 3, BLUED, bevel=1, curve=7)
    house = slab('house', [(-62, -23, 2), (-36, -14), (108, -5), (108, -11, 4), (98, -15, 3), (24, -21, 3), (-36, -21, 3), (-62, -29, 3)], -9.4, 9.4, BLUED, 1.6, 2)
    cut(house, block('slot', (2, 34), (-4.6, 4.6), (-40, 0), DARK, 0))
    floor = slab('floor', [(40, -17), (97, -13), (97, -16.6, 2), (40, -21.4, 2)], -10.4, 10.4, BLUED, 1.2, 2)
    heads = [lathe('head', [(z, 4), (z + 0.8, 5), (z + 5, 5)], BRIGHT, axis='Z', at=x, sides=20) for x, z in ((-52, -28.4), (103, -14))]
    return [bow, house, floor, *heads]


def barrel():
    pipe = lathe('barrel', [(150, 14.8), (184, 14.6), (186, 14.8), (264, 13.8), (268, 11.6), (500, 10.4), (504, 9.6), (640, 9), (MUZZLE - 1.4, 8), (MUZZLE, 6.8)], TUBE, z=BORE, sides=44)
    cut(pipe, lathe('bore', [(700, 4), (MUZZLE - 2, 4), (MUZZLE + 1, 5.6)], DARK, z=BORE, sides=24))
    hand = loft('hand', [(230, 47, 17, 14, 2.4), (234, 47, 17.8, 15, 2.4), (300, 46, 17.4, 15, 2.4), (484, 45.6, 15.4, 13.4, 2.4), (522, 45.6, 14.4, 12.4, 2.4), (526, 45.6, 13.4, 11.4, 2.4)], WOOD, 44, 4)
    band = loft('band', [(487, 36, 17, 26, 2.8), (489, 36, 18.4, 27.4, 2.8), (504, 36, 18.4, 27.4, 2.8), (506, 36, 17, 26, 2.8)], BLUED, 44, 1)
    spring = slab('spring', [(505, 26, 1), (548, 26, 2), (548, 32, 2), (505, 32, 1)], -18, -15.6, BLUED, 0.8, 2)
    loop = strap('loop', [(491, 30), (486, 6, 6), (510, 6, 6), (504, 30)], 4, 3.4, DARK, y=20, bevel=1)
    nose = loft('nose', [(618, 34, 15, 20, 2.8), (620, 34, 16.4, 21.4, 2.8), (641, 34, 15.4, 20.4, 2.8), (643, 34, 13.6, 18.6, 2.8)], BLUED, 44, 1)
    lug = slab('lug', [(642, 18, 1), (676, 18, 2), (676, 30, 2), (642, 32)], -5.6, 5.6, BLUED, 1.2, 2)
    cut(lug, *[block('rail', (650, 680), sorted((way * 3.8, way * 9)), (21, 25), DARK, 0) for way in (-1, 1)])
    rod = lathe('rod', [(640, 2.9), (700, 2.9), (701, 4), (712, 4), (714, 2.6)], BRIGHT, z=33.4, sides=20)
    return [pipe, hand, band, spring, loop, nose, lug, rod]


def sights():
    base = slab('base', [(186, 56), (262, 56), (260, 64, 5), (240, 63, 10), (210, 69, 12), (190, 69, 2), (186, 66, 2)], -8.6, 8.6, BLUED, 1.2, 2)
    leaf = slab('leaf', [(184, 70), (258, 65.4), (258, 69), (196, 74), (184, 74)], -5.8, 5.8, BLUED, 0.6, 2)
    ticks = [block('tick', (206 + i * 5.4, 206.9 + i * 5.4), (-4.6, 4.6 if i % 2 else 0), (72.9 - i * 0.42, 73.5 - i * 0.42), DARK, 0) for i in range(9)]
    slide = slab('slide', [(208, 66.6, 1), (221, 65.8, 1), (221, 76.4, 2), (208, 77.2, 2)], -10.4, 10.4, BLUED, 1, 2)
    studs = [lathe('stud', [(way * 10, 4), (way * 12.6, 4), (way * 13.2, 3)], DARK, z=70, axis='Y', at=214.4, sides=18) for way in (-1, 1)]
    notch = run('notch', [(-6.6, 72), (6.6, 72), (6.6, 79, 1), (2.6, 79), (0, 75.4), (-2.6, 79), (-6.6, 79, 1)], 183, 189, BLUED, 0.4)
    collar = lathe('collar', [(752, 10.4), (753, 11.4), (781, 11.4), (782, 10.4)], BLUED, z=BORE, sides=40)
    ramp = slab('ramp', [(752, 54), (782, 54), (780, 64, 3), (756, 64, 3)], -5.8, 5.8, BLUED, 1.2, 2)
    blade = run('blade', [(-1.5, 63), (1.5, 63), (0.5, 78), (-0.5, 78)], 762, 773, DARK, 0.2)
    turns = [math.radians(-38 + i * 256 / 20) for i in range(21)]
    hood = run('hood', [(math.cos(turn) * 10.6, 73 + math.sin(turn) * 10.6) for turn in turns] + [(math.cos(turn) * 9.2, 73 + math.sin(turn) * 9.2) for turn in turns[::-1]], 750, 784, BLUED, 0.4)
    return [base, leaf, *ticks, slide, *studs, notch, collar, ramp, blade, hood]


def action():
    bolt = lathe('bolt', [(-58, 8.8), (90, 8.8), (91, 10), (97, 10), (99, 8.8)], BRIGHT, z=BORE, sides=40)
    vents = [slab('vent', [(x, 50, 2), (x + 14, 50, 2), (x + 14, 54, 2), (x, 54, 2)], 5, 12, DARK, 0) for x in (54, 76)]
    cut(bolt, *vents)
    claw = slab('claw', [(-2, 41, 2), (96, 41, 2), (98, 44, 2), (98, 49, 2), (96, 51, 2), (-2, 51, 2)], -11.6, -7.6, BLUED, 1, 2)
    ring = lathe('claspring', [(18, 9), (18.6, 10), (28, 10), (28.6, 9)], BLUED, z=BORE, sides=36)
    shroud = lathe('shroud', [(-88, 9.6), (-87, 11), (-76, 12.4), (-62, 12.4), (-57, 10.4)], BRIGHT, z=BORE, sides=40)
    gas = slab('shield', [(-66, 40, 2), (-60, 40, 1), (-60, 56, 1), (-66, 56, 2)], 4, 15.4, BRIGHT, 1.2, 2)
    cock = lathe('cock', [(-104, 5), (-103, 7), (-94, 7.4), (-92, 6), (-86, 6)], BRIGHT, z=BORE, sides=32)
    stem = lathe('stem', [(-90, 4.6), (-70, 4.6)], BRIGHT, z=57, sides=20)
    flag = slab('flag', [(-88, 56, 2), (-80, 56, 2), (-78, 66, 3), (-80, 74, 4), (-88, 74, 4), (-91, 66, 4)], -3, 3, BRIGHT, 1.4, 2)
    cut(flag, *[block('line', (-92, -76), sorted((way * 2.6, way * 4)), (z, z + 1), DARK, 0) for z in (66, 68.4, 70.8) for way in (-1, 1)])
    root = slab('root', [(-46, 43, 3), (-24, 43, 3), (-26, 57, 5), (-44, 57, 5)], -13, 2, BRIGHT, 2.4, 3)
    arm = run('arm', [(-6, 56, 3), (-18, 53.4, 7), (-32, 36, 9), (-40, 13, 1), (-47, 15, 1), (-39.4, 41, 9), (-22, 62, 9), (-6, 62, 3)], -41, -29, BRIGHT, 3, 3)
    knob = lathe('knob', [(-4, 2), (-3, 5.4), (1, 8), (6, 9), (11, 8), (15, 5.4), (18, 4.6)], BRIGHT, y=-43.6, axis='Z', at=-35, sides=32)
    return [bolt, claw, ring, shroud, gas, cock, stem, flag, root, arm, knob]


def trigger():
    return [slab('blade', [(6, -10, 3), (18, -10, 3), (22, -20, 6), (19, -30, 8), (23, -38, 2), (20.4, -39.2, 1), (13.6, -30, 8), (14.6, -20, 6), (7, -15, 4)], -3.6, 3.6, BRIGHT, 1.4, 2)]


made = {'body': [*stock(), *receiver(), *guard(), *barrel(), *sights()], 'action': action(), 'trigger': trigger()}
marks = {
    'finger': (13 * MM, 0, -26 * MM), 'rightGrip': (-74 * MM, 0, -22 * MM), 'leftGrip': (232 * MM, 0, 0), 'muzzle': (MUZZLE * MM, 0, BORE * MM), 'ejection': (48 * MM, -12 * MM, 52 * MM), 'sights': (186 * MM, 0, 78 * MM), 'pull': (-34 * MM, -66 * MM, 32 * MM),
}
notes = {'style': 'bolt', 'long': True, 'stroke': 92 * MM, 'pull': 'R'}
facts = {'poses': {'port': {'at': [-22, 136, 40], 'along': [0.8, -0.3, 0.4], 'across': [-0.4, 0, -0.9]}, 'pressed': {'at': [-22, 106, 40], 'along': [0.8, -0.3, 0.4], 'across': [-0.4, 0, -0.9]}}}
work('kar98', made, paints, marks, notes, {'trigger': (12 * MM, 0, -10 * MM), 'action': (0, 0, BORE * MM)}, {'action': 0.9}, {'trigger': ('body',), 'body': ('trigger',), 'action': ()}, facts)
