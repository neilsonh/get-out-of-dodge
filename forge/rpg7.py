import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pack
from craft import timber
from paint import enamel, etched, plain, polymer, steel
from shapes import MM, block, cut, lathe, loft, rivet, slab, strap
from smithy import work
from tubes import band, bead, drab, sector, stud, webbing, wrapped

AXIS = 84
FRONT = 374
REAR = -456
GLASS = (38, 112)

pack.clear()
title = etched('title', [('РПГ-7В', 236, 20, 11), ('1968  К 4172', 236, 8, 7)], (184, 3), (290, 36), 1, 8)
number = etched('number', [('К 4172', 22, 40, 6), ('1968', 22, 32, 5)], (-10, 28), (54, 50), 1)
tubing = enamel('tubing', (0.076, 0.076, 0.073), rough=0.42, wear=1.6, marks=((*wrapped(title, AXIS, 23.4), (0.42, 0.41, 0.36)),))
shell = enamel('shell', (0.07, 0.07, 0.068), rough=0.46, wear=1.6, marks=(number,))
scorched = steel('scorched', (0.105, 0.092, 0.08), rough=0.5, wear=0.7, warm=(0.16, 0.085, 0.045))
dark = steel('dark', (0.092, 0.09, 0.087), rough=0.4, wear=1.1)
bright = steel('bright', (0.36, 0.35, 0.33), bare=(0.55, 0.54, 0.52), rough=0.3, wear=0.7, warm=(0.25, 0.23, 0.2))
wood = timber('wood', (0.33, 0.152, 0.057), (0.135, 0.05, 0.018), gloss=0.38, wear=1.3, coarse=0.8)
upright = timber('upright', (0.3, 0.132, 0.05), (0.125, 0.046, 0.017), axis='z', gloss=0.38, wear=1.3, coarse=0.8)
rubber = polymer('rubber', (0.022, 0.0215, 0.021), rough=0.7, grain=0.6, wear=0.5)
sight_ = enamel('sight', (0.066, 0.068, 0.064), rough=0.5, wear=1.4)
lens = plain('lens', (0.03, 0.045, 0.105), 0.05, 0.0)
shot = drab('shot', (0.062, 0.078, 0.036), rough=0.46, chips=0.8, marks=(wrapped(etched('shot', [('ПГ-7В', 470, 14, 11), ('А-IX-1  68', 470, 4, 6)], (438, 0), (502, 30), 1, 8), AXIS, 42.6),), ink=(0.03, 0.03, 0.028))
paints = [tubing, shell, scorched, dark, bright, wood, upright, rubber, sight_, lens, shot]
TUBE, SHELL, SCORCHED, DARK, BRIGHT, WOOD, UPRIGHT, RUBBER, SIGHT, LENS, SHOT = (paint.material for paint in paints)


def barrel():
    pipe = lathe('pipe', [(-300, 23), (-290, 26), (-250, 27.4), (-60, 27.4), (-52, 27), (-38, 24), (100, 23.2), (350, 23), (352, 25), (370, 25.2), (FRONT, 24)], TUBE, z=AXIS, sides=72)
    cut(pipe, lathe('bore', [(150, 19), (152, 20.6), (FRONT - 4, 20.6), (FRONT + 1, 22.4)], DARK, z=AXIS, sides=56))
    cut(pipe, slab('notch', [(364, 100), (380, 100), (380, 116), (364, 116)], -3, 3, DARK, 0))
    cone = lathe('cone', [(REAR, 47.4), (REAR + 1, 49), (REAR + 8, 49.4), (REAR + 12, 47), (-430, 39), (-416, 31), (-400, 24.6), (-392, 23.4), (-300, 23.2), (-296, 24)], SCORCHED, z=AXIS, sides=72)
    cut(cone, lathe('mouth', [(REAR - 1, 46), (REAR + 8, 44), (-430, 35), (-412, 26), (-396, 19), (-310, 18)], SCORCHED, z=AXIS, sides=64))
    made = [pipe, cone, bead('weld', 350.6, AXIS, 23, TUBE, 1.8, 0.9, 100, 50), bead('weld', -38, AXIS, 24, TUBE, 2.2, 0.9, 100, 50), bead('weld', -297, AXIS, 24, SCORCHED, 2.4, 1, 100, 50)]
    made += [band('cuff', -330, 14, AXIS, 23.2, DARK, 2.4, 60), stud('screw', -323, 0.7, AXIS, 25, 3, BRIGHT, 1.6, 14)]
    return made


def guard():
    line = [(-222, 32), (-216, 33.4), (-190, 34.4), (-140, 34.8), (-90, 34.4), (-64, 33.6), (-58, 32.4)]
    made = []
    for middle in (0, math.pi):
        half = sector('half', line, middle - 1.49, middle + 1.49, AXIS, 27.6, WOOD, 40, 1.8, 3)
        made.append(half)
    for x in (-228, -58):
        made += [band('hoop', x, 10, AXIS, 33.2, SHELL, 2.6, 72), stud('screw', x + 5, 0.86, AXIS, 35.4, 3.6, BRIGHT, 1.6, 16), stud('screw', x + 5, math.pi - 0.86, AXIS, 35.4, 3.6, BRIGHT, 1.6, 16)]
    for turn in (0.95, math.pi - 0.95):
        for x in (-200, -78):
            made += [stud('cup', x, turn, AXIS, 34, 5, SHELL, 1.2, 20), stud('screw', x, turn, AXIS, 34.8, 3, BRIGHT, 1.1, 14)]
    return made


def grips():
    frame = slab('frame', [(-36, 64), (-34, 14, 5), (-20, 6, 6), (68, 6, 5), (80, 18, 6), (84, 64)], -12.4, 12.4, SHELL, 2.4, 3)
    cut(frame, slab('slot', [(26, 12), (26, -8), (52, -8), (52, 12)], -4.8, 4.8, DARK, 0), slab('slot', [(-44, 20), (-24, 20), (-24, 50), (-44, 50)], -4.6, 4.6, DARK, 0))
    press = [slab('press', [(-20, 14, 3), (64, 14, 3), (70, 26, 3), (70, 28, 3), (-24, 28, 3)], *sorted((way * 11.6, way * 13.6)), SHELL, 1, 2) for way in (-1, 1)]
    cheeks = [slab('cheek', [(-30, 52, 3), (78, 52, 3), (74, 72, 6), (-26, 72, 6)], *sorted((way * 11, way * 15)), SHELL, 1.4, 2) for way in (-1, 1)]
    pins = [rivet('pin', x, z, way, 12.4, 3.2, BRIGHT, 1.3) for way in (-1, 1) for x, z in ((-28, 36), (40, 36), (68, 42), (-24, 20))]
    bow = strap('bow', [(3, 9), (6, -8, 8), (18, -20, 10), (48, -20, 10), (62, -8, 8), (66, 10)], 11, 2.8, SHELL, bevel=0.8, curve=7)
    safe = lathe('safe', [(-16, 3.6), (-15, 5), (15, 5), (16, 3.6)], DARK, z=11, axis='Y', at=-14, sides=20)
    rows = [(6, -8, 13, 22), (-12, -9, 14.5, 20), (-36, -15, 15.5, 20), (-64, -24, 16, 20), (-92, -33, 16, 22), (-100, -35, 13, 20)]
    hold = loft('hold', [(*row, 2.7) for row in rows], UPRIGHT, 36, 4, across='Z', bevel=1.4)
    rows = [(62, 148, 12, 12), (40, 148, 15, 16), (0, 146, 16, 17), (-48, 142, 16.5, 18), (-58, 141, 14, 16)]
    front = loft('front', [(*row, 2.5) for row in rows], UPRIGHT, 36, 4, across='Z', bevel=1.4)
    heads = [lathe('head', [(-way, 3.4), (-way + 0.8, 4.8), (way - 0.8, 4.8), (way, 3.4)], BRIGHT, z=z, axis='Y', at=x, sides=18) for x, z, way in ((-11, -24, 15.8), (-26, -72, 16.7), (147, 24, 16.2), (143, -36, 17))]
    collar = band('collar', 134, 28, AXIS, 23, SHELL, 3.4, 60)
    lug = slab('lug', [(136, 46), (160, 46), (160, 64), (136, 64)], -13, 13, SHELL, 1.6, 2)
    screws = [stud('screw', 148, turn, AXIS, 26, 4, BRIGHT, 1.8, 16) for turn in (0.5, math.pi - 0.5)]
    loops = [strap('loop', [(x - 9, 84), (x - 9, 96, 4), (x + 9, 96, 4), (x + 9, 84)], 3.4, 3.2, DARK, y=y, bevel=1) for x, y in ((190, 26), (-262, 30))]
    return [frame, *press, *cheeks, *pins, bow, safe, hold, front, *heads, collar, lug, *screws, *loops]


def irons():
    made = [band('mount', 112, 22, AXIS, 23.1, SHELL, 2.4, 60), slab('base', [(113, 104), (134, 104), (134, 113, 2), (113, 113, 2)], -9.6, 9.6, DARK, 1.2, 2)]
    leaf = slab('leaf', [(121.6, 110), (127, 110), (126.4, 148, 2), (122.2, 148, 2)], -8.4, 8.4, DARK, 0.9, 2)
    cut(leaf, slab('window', [(110, 121), (140, 121), (140, 134), (110, 134)], -4.4, 4.4, DARK, 0), slab('notch', [(110, 139), (140, 139), (140, 152), (110, 152)], -2.6, 2.6, DARK, 0))
    slide = slab('slide', [(120, 126), (128.6, 126), (128.6, 131, 1), (120, 131, 1)], -10.4, 10.4, DARK, 0.8, 2)
    ticks = [block('tick', (120.8, 123), (way * 6.4 - 0.9, way * 6.4 + 0.9), (z, z + 0.8), BRIGHT, 0) for z in (118, 122, 135) for way in (-1, 1)]
    pin = lathe('pin', [(-11, 2.4), (-10.4, 3.2), (10.4, 3.2), (11, 2.4)], BRIGHT, z=109, axis='Y', at=124, sides=16)
    foot = [band('mount', 318, 20, AXIS, 23, SHELL, 2.4, 60), slab('base', [(319, 104), (337, 104), (335, 115, 3), (321, 115, 3)], -6.4, 6.4, DARK, 1.2, 2)]
    post = slab('post', [(325.6, 112), (331, 112), (329.4, 140, 0.6), (327, 140, 0.6)], -1.5, 1.5, DARK, 0.3)
    ears = [slab('ear', [(322, 113), (334, 113), (331.6, 134, 4), (324.4, 134, 4)], *sorted((way * 5, way * 6.8)), DARK, 0.6) for way in (-1, 1)]
    return [*made, leaf, slide, *ticks, pin, *foot, post, *ears]


def optic():
    side, high = GLASS
    rail = slab('rail', [(36, 88, 2), (96, 88, 2), (96, 102, 2), (36, 102, 2)], 20, 30, DARK, 1.4, 2)
    foot = webbing('foot', [(30, 0.36), (102, 0.36)], 22, AXIS, 22.6, 25.6, SHELL, 0.8)
    body = slab('body', [(43, 87, 5), (88, 87, 5), (90, 124, 6), (62, 128, 6), (43, 124, 6)], 25.6, 50, SIGHT, 3, 3)
    tube_ = lathe('tube', [(26, 12), (27, 13), (44, 13), (88, 13), (112, 13.4), (113, 15.2), (124, 15.2), (125, 14)], SIGHT, y=side, z=high, sides=40)
    cut(tube_, lathe('hood', [(116, 12.6), (130, 13.4)], DARK, y=side, z=high, sides=36))
    front = lathe('glass', [(116, 12.8), (118, 11), (119, 5), (119.2, 0.6)], LENS, y=side, z=high, sides=36)
    cup = lathe('cup', [(11, 14.6), (12, 15.8), (15, 16), (17, 14.6), (19, 14.4), (21, 15.6), (23, 14), (25, 15), (27, 14), (30, 14)], RUBBER, y=side, z=high, sides=44)
    cut(cup, lathe('eye', [(8, 13.8), (13, 12.6), (23, 9.8)], RUBBER, y=side, z=high, sides=44))
    back = lathe('glass', [(16.4, 0.6), (16.8, 6), (17.8, 10), (19, 12)], LENS, y=side, z=high, sides=36)
    knob = lathe('knob', [(48, 8), (49, 9), (51, 9), (52, 7.6), (53, 8.4), (59, 8.4), (60, 7.4)], DARK, z=108, axis='Y', at=70, sides=20)
    top = lathe('knob', [(122, 6.6), (127, 6.6), (128, 7.4), (133, 7.4), (134, 6.4)], DARK, y=side, axis='Z', at=76, sides=20)
    cell = lathe('cell', [(46, 6), (47, 7), (66, 7), (68, 6), (69, 4)], SIGHT, y=46, z=92, sides=24)
    lever = slab('lever', [(56, 80, 3), (84, 80, 3), (84, 87, 3), (56, 87, 3)], 31, 36, BRIGHT, 1.2, 2)
    heads = [rivet('head', x, z, 1, 50, 2, BRIGHT, 0.8) for x, z in ((48, 118), (84, 118), (84, 93))]
    return [rail, foot, body, tube_, front, cup, back, knob, top, cell, lever, *heads]


def warhead():
    body = lathe('body', [(418, 17), (430, 17.4), (434, 21), (460, 40.6), (463, 41.6), (482, 42.4), (512, 40.4), (560, 29.4), (616, 13), (617, 12.4)], SHOT, z=AXIS, sides=60)
    crimp = [lathe('crimp', [(460, 40), (460.6, 42.2), (464, 42.6), (465, 41)], SHOT, z=AXIS, sides=60), lathe('crimp', [(488, 41), (488.6, 42.9), (492, 42.8), (493, 40)], DARK, z=AXIS, sides=60)]
    motor = lathe('motor', [(298, 11), (299, 13), (303, 17), (360, 17), (376, 20), (400, 20), (408, 15), (420, 15)], SHOT, z=AXIS, sides=44)
    ring = lathe('ring', [(355, 16), (356, 18.4), (364, 18.4), (365, 16)], BRIGHT, z=AXIS, sides=44)
    holes = [stud('vent', 388, k / 6 * math.tau, AXIS, 18.6, 4, DARK, 1.6, 18) for k in range(6)]
    fuse = lathe('fuse', [(613, 11.6), (614, 13), (625, 13), (626, 10.6), (630, 10), (640, 8.4), (647, 6.4), (648, 4.6)], BRIGHT, z=AXIS, sides=32)
    cap = lathe('cap', [(612, 12), (612.6, 13.4), (616, 13.4), (616.6, 12)], DARK, z=AXIS, sides=32)
    return [body, *crimp, motor, ring, *holes, fuse, cap]


def trigger():
    return [slab('trigger', [(32, 14.7, 2), (41.6, 14.7, 2), (42, 5, 6), (37.6, -4, 7), (42.9, -14, 2), (40, -15.1, 1), (32.6, -5, 8), (30.9, 5, 5)], -4, 4, BRIGHT, 1.4, 2)]


def hammer():
    body = slab('hammer', [(-34, 18, 3), (-26.2, 18, 3), (-28, 38, 3), (-36, 46, 3), (-47.5, 46, 2), (-46.6, 41, 2), (-37, 37, 4)], -4, 4, BRIGHT, 1.2, 2)
    cut(body, *[block('line', (x, x + 0.9), (-6, 6), (45.2, 48), DARK, 0) for x in (-46, -44, -42, -40)])
    return [body]


made = {'body': [*barrel(), *guard(), *grips(), *irons(), *optic()], 'trigger': trigger(), 'hammer': hammer(), 'mag': warhead()}
marks = {'leftGrip': (146 * MM, 0, 2 * MM), 'muzzle': (376 * MM, 0, AXIS * MM), 'ejection': (380 * MM, 0, AXIS * MM), 'sights': (124 * MM, 0, 140 * MM), 'rightGrip': (-33.6 * MM, -29.4 * MM, -42 * MM), 'finger': (46.4 * MM, -1 * MM, 1.3 * MM), 'magazine': (470 * MM, 0 * MM, 84 * MM)}
notes = {'style': 'tube', 'long': True}
facts = {
    'upright': True, 'butt': 230, 'tilt': 1,
    'poses': {'mag': {'at': [52, 84, 470], 'along': [-0.7, 0, -0.7], 'across': [0, 1, 0]}, 'pulled': {'at': [60, 60, 800], 'along': [-0.7, 0, -0.7], 'across': [0, 1, 0]}},
}
work('rpg7', made, paints, marks, notes, {'trigger': (34 * MM, 0, 17 * MM), 'hammer': (-30 * MM, 0, 24 * MM)}, {'mag': 0.8, 'trigger': 0.8, 'hammer': 0.8}, {'trigger': ('body',), 'hammer': ('body',), 'body': ('trigger',), 'mag': ()}, facts)
